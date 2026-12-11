import asyncio
from contextlib import asynccontextmanager, suppress
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from app.config import settings
from app.cv import camera_engine
from app.database import ACTIVE_DB_BACKEND, Base, SessionLocal, engine
from app.models import RestaurantTable
from app.routers import alerts, analytics, auth, camera, queue, settings as settings_router, staff, tables
from app.seed import seed_database
from app.services.table_engine import (
    check_waiter_overdue_alerts,
    get_system_settings,
    serialize_table,
)
from app.services.ws_manager import ws_manager
from fastapi.middleware.cors import CORSMiddleware
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("smarttable.main")


async def _waiter_monitor_loop() -> None:
    while True:
        await asyncio.sleep(10)
        db = SessionLocal()
        try:
            newly_triggered = check_waiter_overdue_alerts(db)
            if newly_triggered:
                await ws_manager.broadcast(
                    "alerts_updated",
                    {"newly_triggered": len(newly_triggered)},
                )
            # Broadcast fresh table timer snapshot
            s = get_system_settings(db)
            all_tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
            await ws_manager.broadcast(
                "tables_snapshot",
                {
                    "tables": [
                        serialize_table(t, s.waiter_alert_threshold_seconds).model_dump(mode="json")
                        for t in all_tables
                    ]
                },
            )
        except Exception as exc:
            logger.error("Waiter monitor error: %s", exc)
        finally:
            db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    ws_manager.set_event_loop(asyncio.get_running_loop())
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()

    monitor_task = asyncio.create_task(_waiter_monitor_loop())
    logger.info("SmartTable AI started (DB backend: %s)", ACTIVE_DB_BACKEND)
    try:
        yield
    finally:
        camera_engine.stop()
        monitor_task.cancel()
        with suppress(asyncio.CancelledError):
            await monitor_task


app = FastAPI(
    
    title="SmartTable AI API",
    version="1.0.0",
    description="AI-Powered Smart Restaurant Table Management System",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[*settings.cors_origins_list,"https://smart-restaurant-frontend-eta.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(tables.router)
app.include_router(alerts.router)
app.include_router(queue.router)
app.include_router(staff.router)
app.include_router(analytics.router)
app.include_router(camera.router)
app.include_router(settings_router.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "db_backend": ACTIVE_DB_BACKEND,
        "camera_running": camera_engine.running,
    }


@app.websocket("/ws/live")
async def websocket_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep connection alive and handle client pings
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text('{"type":"pong"}')
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
    except Exception:
        ws_manager.disconnect(websocket)
