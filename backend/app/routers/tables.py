from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import RestaurantTable, User
from app.schemas import TableAssignWaiter, TableCreate, TableOut, TableStatusUpdate
from app.security import get_current_user, require_roles
from app.services.queue_predictor import refresh_queue_recommendations
from app.services.table_engine import (
    get_system_settings,
    mark_waiter_responded,
    serialize_table,
    transition_table_status,
)
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/tables", tags=["tables"])


async def _broadcast_tables(db: Session) -> None:
    s = get_system_settings(db)
    tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
    await ws_manager.broadcast(
        "tables_snapshot",
        {"tables": [serialize_table(t, s.waiter_alert_threshold_seconds).model_dump(mode="json") for t in tables]},
    )


@router.get("", response_model=List[TableOut])
def list_tables(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    s = get_system_settings(db)
    tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
    return [serialize_table(t, s.waiter_alert_threshold_seconds) for t in tables]


@router.get("/summary")
def tables_summary(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    tables = db.query(RestaurantTable).all()
    return {
        "total": len(tables),
        "available": sum(1 for t in tables if t.status == "available"),
        "occupied": sum(1 for t in tables if t.status == "occupied"),
        "needs_cleaning": sum(1 for t in tables if t.status == "needs_cleaning"),
        "reserved": sum(1 for t in tables if t.status == "reserved"),
    }


@router.post("", response_model=TableOut, status_code=status.HTTP_201_CREATED)
async def create_table(
    payload: TableCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "manager")),
):
    existing = db.query(RestaurantTable).filter(RestaurantTable.table_number == payload.table_number).first()
    if existing:
        raise HTTPException(status_code=400, detail="Table number already exists")
    tbl = RestaurantTable(**payload.model_dump())
    db.add(tbl)
    db.commit()
    db.refresh(tbl)
    await _broadcast_tables(db)
    s = get_system_settings(db)
    return serialize_table(tbl, s.waiter_alert_threshold_seconds)


@router.patch("/{table_id}/status", response_model=TableOut)
async def update_table_status(
    table_id: int,
    payload: TableStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == table_id).first()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")

    if tbl.status == "needs_cleaning" and payload.status == "available":
        raise HTTPException(
            status_code=400,
            detail="Table needs cleaning first. Use Mark as Cleaned action to set Available.",
        )

    src = payload.detection_source
    if current_user.role in ("admin", "manager") and payload.status == "available" and tbl.status == "occupied":
        # Regular leave still goes to needs_cleaning unless explicitly reset
        src = payload.detection_source

    transition_table_status(
        db,
        tbl,
        payload.status,
        party_size=payload.party_size or 2,
        reserved_for=payload.reserved_for,
        detection_source=src,
    )
    refresh_queue_recommendations(db)
    await _broadcast_tables(db)
    await ws_manager.broadcast("alerts_updated", {"table_id": table_id})
    await ws_manager.broadcast("queue_updated", {})
    await ws_manager.broadcast("tasks_updated", {})
    s = get_system_settings(db)
    return serialize_table(tbl, s.waiter_alert_threshold_seconds)


@router.post("/{table_id}/mark-cleaned", response_model=TableOut)
async def mark_table_cleaned(
    table_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == table_id).first()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")
    if tbl.status != "needs_cleaning":
        raise HTTPException(status_code=400, detail="Table is not awaiting cleaning")

    transition_table_status(db, tbl, "available", detection_source="cleaning_staff")
    refresh_queue_recommendations(db)
    await _broadcast_tables(db)
    await ws_manager.broadcast("alerts_updated", {"table_id": table_id})
    await ws_manager.broadcast("queue_updated", {})
    await ws_manager.broadcast("tasks_updated", {})
    s = get_system_settings(db)
    return serialize_table(tbl, s.waiter_alert_threshold_seconds)


@router.post("/{table_id}/waiter-responded", response_model=TableOut)
async def waiter_responded(
    table_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == table_id).first()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")
    mark_waiter_responded(db, tbl, current_user)
    await _broadcast_tables(db)
    await ws_manager.broadcast("alerts_updated", {"table_id": table_id})
    await ws_manager.broadcast("tasks_updated", {})
    s = get_system_settings(db)
    return serialize_table(tbl, s.waiter_alert_threshold_seconds)


@router.patch("/{table_id}/assign-waiter", response_model=TableOut)
async def assign_waiter(
    table_id: int,
    payload: TableAssignWaiter,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "manager")),
):
    tbl = db.query(RestaurantTable).filter(RestaurantTable.id == table_id).first()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")
    tbl.assigned_waiter_id = payload.waiter_id
    db.commit()
    db.refresh(tbl)
    await _broadcast_tables(db)
    s = get_system_settings(db)
    return serialize_table(tbl, s.waiter_alert_threshold_seconds)
