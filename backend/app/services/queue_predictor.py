from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.models import QueueEntry, RestaurantTable, TableSession
from app.schemas import QueueEntryOut
from app.services.table_engine import _ensure_aware, get_system_settings


def estimate_table_free_minutes(
    table: RestaurantTable,
    avg_occ_seconds: float,
    avg_clean_seconds: float,
) -> Tuple[int, str]:
    now = datetime.now(timezone.utc)
    if table.status == "available":
        return 0, f"{table.table_number} is immediately available"

    if table.status == "needs_cleaning":
        clean_since = _ensure_aware(table.cleaning_since) or now
        elapsed_clean = max(0, (now - clean_since).total_seconds())
        rem_sec = max(60, avg_clean_seconds - elapsed_clean)
        mins = max(1, round(rem_sec / 60))
        return mins, f"{table.table_number} is being cleaned (~{mins}m)"

    if table.status == "occupied":
        occ_since = _ensure_aware(table.occupied_since) or now
        elapsed_occ = max(0, (now - occ_since).total_seconds())
        rem_occ = max(240, avg_occ_seconds - elapsed_occ)
        total_sec = rem_occ + avg_clean_seconds
        mins = max(3, round(total_sec / 60))
        return mins, f"{table.table_number} expected free in ~{mins}m (incl. cleaning)"

    # reserved
    return 45, f"{table.table_number} is reserved"


def recommend_table_for_party(
    db: Session,
    party_size: int,
    preferences: Optional[str] = None,
    exclude_table_ids: Optional[set] = None,
) -> Tuple[Optional[RestaurantTable], int, str]:
    settings_row = get_system_settings(db)
    avg_clean = float(settings_row.cleaning_avg_seconds or 240)

    avg_occ_row = (
        db.query(func.avg(TableSession.occupancy_duration_seconds))
        .filter(TableSession.occupancy_duration_seconds > 0)
        .scalar()
    )
    avg_occ = float(avg_occ_row) if avg_occ_row else 2700.0

    tables = db.query(RestaurantTable).all()
    candidates = [
        t
        for t in tables
        if t.capacity >= party_size
        and t.status != "reserved"
        and (not exclude_table_ids or t.id not in exclude_table_ids)
    ]
    if not candidates:
        candidates = [t for t in tables if t.status != "reserved"]
    if not candidates:
        return None, 25, "All tables currently reserved or occupied"

    pref_lower = (preferences or "").strip().lower()

    best_score = float("inf")
    best_table: Optional[RestaurantTable] = None
    best_wait = 15
    best_reason = ""

    for tbl in candidates:
        est_mins, reason = estimate_table_free_minutes(tbl, avg_occ, avg_clean)
        waste_penalty = max(0, tbl.capacity - party_size) * 2.5
        pref_bonus = -3.0 if (pref_lower and pref_lower in tbl.zone.lower()) else 0.0
        score = est_mins + waste_penalty + pref_bonus
        if score < best_score:
            best_score = score
            best_table = tbl
            best_wait = est_mins
            best_reason = reason

    return best_table, best_wait, best_reason


def refresh_queue_recommendations(db: Session) -> List[QueueEntryOut]:
    waiting = (
        db.query(QueueEntry)
        .filter(QueueEntry.status == "waiting")
        .order_by(QueueEntry.joined_at.asc())
        .all()
    )
    reserved_rec_ids: set[int] = set()
    results: List[QueueEntryOut] = []

    for idx, entry in enumerate(waiting):
        tbl, wait_mins, reason = recommend_table_for_party(
            db, entry.party_size, entry.preferences, exclude_table_ids=reserved_rec_ids
        )
        if tbl and tbl.status == "available":
            reserved_rec_ids.add(tbl.id)
        else:
            # Add modest queue stagger if earlier groups are waiting
            wait_mins = wait_mins + idx * 3

        entry.recommended_table_id = tbl.id if tbl else None
        entry.estimated_wait_minutes = wait_mins
        results.append(
            QueueEntryOut(
                id=entry.id,
                customer_name=entry.customer_name,
                party_size=entry.party_size,
                phone=entry.phone,
                preferences=entry.preferences,
                status=entry.status,
                recommended_table_id=entry.recommended_table_id,
                recommended_table_number=tbl.table_number if tbl else None,
                recommendation_reason=reason,
                estimated_wait_minutes=wait_mins,
                joined_at=entry.joined_at,
                seated_at=entry.seated_at,
            )
        )
    db.commit()
    return results


def get_next_available_predictions(db: Session) -> List[Dict]:
    settings_row = get_system_settings(db)
    avg_clean = float(settings_row.cleaning_avg_seconds or 240)
    avg_occ_row = (
        db.query(func.avg(TableSession.occupancy_duration_seconds))
        .filter(TableSession.occupancy_duration_seconds > 0)
        .scalar()
    )
    avg_occ = float(avg_occ_row) if avg_occ_row else 2700.0

    tables = db.query(RestaurantTable).all()
    predictions = []
    for tbl in tables:
        mins, reason = estimate_table_free_minutes(tbl, avg_occ, avg_clean)
        predictions.append(
            {
                "table_id": tbl.id,
                "table_number": tbl.table_number,
                "zone": tbl.zone,
                "capacity": tbl.capacity,
                "current_status": tbl.status,
                "estimated_free_minutes": mins,
                "reason": reason,
            }
        )
    predictions.sort(key=lambda x: (x["estimated_free_minutes"], x["capacity"]))
    return predictions
