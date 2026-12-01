from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import QueueEntry, RestaurantTable, User
from app.schemas import QueueCreate, QueueEntryOut
from app.security import get_current_user
from app.services.queue_predictor import (
    get_next_available_predictions,
    refresh_queue_recommendations,
)
from app.services.table_engine import (
    get_system_settings,
    serialize_table,
    transition_table_status,
)
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/queue", tags=["queue"])


@router.get("", response_model=List[QueueEntryOut])
def list_queue(
    status: Optional[str] = Query(default="waiting"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    if status == "waiting":
        return refresh_queue_recommendations(db)
    q = db.query(QueueEntry).order_by(QueueEntry.joined_at.desc())
    if status:
        q = q.filter(QueueEntry.status == status)
    entries = q.limit(50).all()
    tables = {t.id: t.table_number for t in db.query(RestaurantTable).all()}
    return [
        QueueEntryOut(
            id=e.id,
            customer_name=e.customer_name,
            party_size=e.party_size,
            phone=e.phone,
            preferences=e.preferences,
            status=e.status,
            recommended_table_id=e.recommended_table_id,
            recommended_table_number=tables.get(e.recommended_table_id),
            recommendation_reason=None,
            estimated_wait_minutes=e.estimated_wait_minutes,
            joined_at=e.joined_at,
            seated_at=e.seated_at,
        )
        for e in entries
    ]


@router.get("/availability-predictions")
def availability_predictions(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return get_next_available_predictions(db)


@router.post("", response_model=List[QueueEntryOut])
async def add_to_queue(
    payload: QueueCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    entry = QueueEntry(
        customer_name=payload.customer_name.strip(),
        party_size=payload.party_size,
        phone=payload.phone,
        preferences=payload.preferences,
        status="waiting",
    )
    db.add(entry)
    db.commit()
    updated = refresh_queue_recommendations(db)
    await ws_manager.broadcast("queue_updated", {})
    return updated


@router.post("/{queue_id}/seat")
async def seat_party(
    queue_id: int,
    table_id: Optional[int] = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    entry = db.query(QueueEntry).filter(QueueEntry.id == queue_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Queue entry not found")
    if entry.status != "waiting":
        raise HTTPException(status_code=400, detail="Customer group is not in waiting state")

    chosen_table_id = table_id or entry.recommended_table_id
    if not chosen_table_id:
        raise HTTPException(status_code=400, detail="No table selected or recommended")

    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == chosen_table_id).first()
    if not tbl:
        raise HTTPException(status_code=404, detail="Target table not found")
    if tbl.status != "available":
        raise HTTPException(
            status_code=400,
            detail=f"Table {tbl.table_number} is currently {tbl.status.replace('_', ' ')}.",
        )

    transition_table_status(
        db,
        tbl,
        "occupied",
        party_size=entry.party_size,
        detection_source="queue_seating",
    )
    entry.status = "seated"
    entry.recommended_table_id = tbl.id
    entry.seated_at = datetime.now(timezone.utc)
    db.commit()

    refresh_queue_recommendations(db)
    s = get_system_settings(db)
    tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
    await ws_manager.broadcast(
        "tables_snapshot",
        {"tables": [serialize_table(t, s.waiter_alert_threshold_seconds).model_dump(mode="json") for t in tables]},
    )
    await ws_manager.broadcast("queue_updated", {})
    await ws_manager.broadcast("tasks_updated", {})
    return {"ok": True, "seated_table": tbl.table_number}


@router.delete("/{queue_id}")
async def cancel_queue_entry(
    queue_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    entry = db.query(QueueEntry).filter(QueueEntry.id == queue_id).first()
    if not entry:
        raise HTTPException(status_code=404, detail="Queue entry not found")
    entry.status = "cancelled"
    db.commit()
    refresh_queue_recommendations(db)
    await ws_manager.broadcast("queue_updated", {})
    return {"ok": True}
