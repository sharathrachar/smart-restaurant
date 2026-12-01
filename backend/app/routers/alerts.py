from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Alert, RestaurantTable, User
from app.schemas import AlertOut
from app.security import get_current_user
from app.services.table_engine import (
    check_waiter_overdue_alerts,
    get_system_settings,
    mark_waiter_responded,
    serialize_alert,
    serialize_table,
)
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


@router.get("", response_model=List[AlertOut])
def list_alerts(
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    check_waiter_overdue_alerts(db)
    q = db.query(Alert).order_by(Alert.triggered_at.desc())
    if status:
        q = q.filter(Alert.status == status)
    return [serialize_alert(a) for a in q.limit(100).all()]


@router.post("/{alert_id}/resolve", response_model=AlertOut)
async def resolve_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.status == "resolved":
        return serialize_alert(alert)

    now = datetime.now(timezone.utc)
    alert.status = "resolved"
    alert.resolved_at = now
    alert.resolved_by = current_user.id

    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == alert.table_id).first()
    if tbl and alert.alert_type == "waiter_response_overdue":
        mark_waiter_responded(db, tbl, current_user)

    db.commit()
    db.refresh(alert)
    s = get_system_settings(db)
    tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
    await ws_manager.broadcast(
        "tables_snapshot",
        {"tables": [serialize_table(t, s.waiter_alert_threshold_seconds).model_dump(mode="json") for t in tables]},
    )
    await ws_manager.broadcast("alerts_updated", {"resolved_alert_id": alert.id})
    await ws_manager.broadcast("tasks_updated", {})
    return serialize_alert(alert)


@router.post("/simulate-overdue/{table_id}")
async def simulate_overdue_waiter(
    table_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Demo helper: fast-forwards a table's occupied_since by 6 minutes to showcase 5-min critical alert."""
    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == table_id).first()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")
    tbl.status = "occupied"
    tbl.occupied_since = datetime.now(timezone.utc) - timedelta(minutes=6, seconds=10)
    tbl.waiter_responded_at = None
    tbl.detection_source = "demo_simulated"
    db.commit()
    check_waiter_overdue_alerts(db)
    s = get_system_settings(db)
    tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
    await ws_manager.broadcast(
        "tables_snapshot",
        {"tables": [serialize_table(t, s.waiter_alert_threshold_seconds).model_dump(mode="json") for t in tables]},
    )
    await ws_manager.broadcast("alerts_updated", {"table_id": table_id})
    return {"ok": True, "message": f"Simulated 6m10s overdue waiter alert on {tbl.table_number}"}
