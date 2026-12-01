from datetime import datetime, timezone
from typing import Optional
from sqlalchemy.orm import Session
from app.models import (
    Alert,
    RestaurantTable,
    StaffTask,
    SystemSetting,
    TableSession,
    User,
)
from app.schemas import AlertOut, TableOut


def _ensure_aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def get_system_settings(db: Session) -> SystemSetting:
    setting = db.query(SystemSetting).first()
    if not setting:
        setting = SystemSetting()
        db.add(setting)
        db.commit()
        db.refresh(setting)
    return setting


def serialize_table(table: RestaurantTable, alert_threshold_seconds: int = 300) -> TableOut:
    now = datetime.now(timezone.utc)
    waiter_waiting = 0
    is_overdue = False
    if table.status == "occupied" and table.occupied_since and not table.waiter_responded_at:
        occ = _ensure_aware(table.occupied_since)
        waiter_waiting = max(0, int((now - occ).total_seconds()))
        is_overdue = waiter_waiting >= alert_threshold_seconds

    return TableOut(
        id=table.id,
        table_number=table.table_number,
        zone=table.zone,
        capacity=table.capacity,
        status=table.status,
        pos_x=table.pos_x,
        pos_y=table.pos_y,
        width=table.width,
        height=table.height,
        camera_roi=table.camera_roi,
        detected_people_count=table.detected_people_count,
        detection_source=table.detection_source,
        assigned_waiter_id=table.assigned_waiter_id,
        assigned_waiter_name=table.assigned_waiter.name if table.assigned_waiter else None,
        occupied_since=table.occupied_since,
        waiter_responded_at=table.waiter_responded_at,
        cleaning_since=table.cleaning_since,
        reserved_for=table.reserved_for,
        waiter_waiting_seconds=waiter_waiting,
        is_waiter_overdue=is_overdue,
        updated_at=table.updated_at or now,
    )


def serialize_alert(alert: Alert) -> AlertOut:
    now = datetime.now(timezone.utc)
    trig = _ensure_aware(alert.triggered_at) or now
    end_t = _ensure_aware(alert.resolved_at) or now
    waiting_seconds = max(0, int((end_t - trig).total_seconds()))
    return AlertOut(
        id=alert.id,
        table_id=alert.table_id,
        table_number=alert.table.table_number if alert.table else f"Table #{alert.table_id}",
        alert_type=alert.alert_type,
        severity=alert.severity,
        message=alert.message,
        status=alert.status,
        assigned_staff_id=alert.assigned_staff_id,
        triggered_at=alert.triggered_at,
        resolved_at=alert.resolved_at,
        waiting_seconds=waiting_seconds,
    )


def _pick_on_duty_cleaner(db: Session) -> Optional[User]:
    cleaner = (
        db.query(User)
        .filter(User.role == "cleaning", User.is_active.is_(True), User.shift_status == "on_duty")
        .first()
    )
    if not cleaner:
        cleaner = db.query(User).filter(User.role == "cleaning", User.is_active.is_(True)).first()
    return cleaner


def transition_table_status(
    db: Session,
    table: RestaurantTable,
    new_status: str,
    party_size: int = 2,
    reserved_for: Optional[str] = None,
    detection_source: str = "manual",
    detected_people: Optional[int] = None,
) -> RestaurantTable:
    now = datetime.now(timezone.utc)
    prev_status = table.status

    if detected_people is not None:
        table.detected_people_count = max(0, detected_people)
    table.detection_source = detection_source
    table.updated_at = now

    # Enforce cleaning workflow when leaving an occupied table
    if prev_status == "occupied" and new_status == "available" and detection_source != "manager_reset":
        new_status = "needs_cleaning"

    if new_status == prev_status:
        if new_status == "reserved" and reserved_for is not None:
            table.reserved_for = reserved_for
        db.commit()
        db.refresh(table)
        return table

    table.status = new_status

    if new_status == "occupied":
        table.occupied_since = now
        table.waiter_responded_at = None
        table.cleaning_since = None
        table.reserved_for = None
        if detected_people is None:
            table.detected_people_count = max(1, party_size)

        # Create a session log
        session = TableSession(
            table_id=table.id,
            party_size=max(1, party_size or table.detected_people_count or 2),
            waiter_id=table.assigned_waiter_id,
            seated_at=now,
            detection_source=detection_source,
        )
        db.add(session)

        # Assign serve_table task to waiter
        if table.assigned_waiter_id:
            db.add(
                StaffTask(
                    title=f"Greet guests at {table.table_number}",
                    description=f"Party of {session.party_size} seated ({detection_source}). Respond within 5 minutes.",
                    task_type="serve_table",
                    table_id=table.id,
                    assigned_to_id=table.assigned_waiter_id,
                    priority="medium",
                    status="pending",
                )
            )

    elif new_status == "needs_cleaning":
        table.cleaning_since = now
        table.detected_people_count = 0
        table.reserved_for = None

        # Close open session
        open_session = (
            db.query(TableSession)
            .filter(TableSession.table_id == table.id, TableSession.vacated_at.is_(None))
            .order_by(TableSession.seated_at.desc())
            .first()
        )
        if open_session:
            open_session.vacated_at = now
            seated_at = _ensure_aware(open_session.seated_at) or now
            open_session.occupancy_duration_seconds = max(0, int((now - seated_at).total_seconds()))

        # Resolve any active waiter alerts for this table since guests left
        active_waiter_alerts = (
            db.query(Alert)
            .filter(
                Alert.table_id == table.id,
                Alert.alert_type == "waiter_response_overdue",
                Alert.status == "active",
            )
            .all()
        )
        for al in active_waiter_alerts:
            al.status = "resolved"
            al.resolved_at = now

        # Notify cleaning staff
        cleaner = _pick_on_duty_cleaner(db)
        existing_clean_alert = (
            db.query(Alert)
            .filter(
                Alert.table_id == table.id,
                Alert.alert_type == "cleaning_required",
                Alert.status == "active",
            )
            .first()
        )
        if not existing_clean_alert:
            db.add(
                Alert(
                    table_id=table.id,
                    alert_type="cleaning_required",
                    severity="warning",
                    message=f"Customers vacated {table.table_number}. Table requires cleaning before next seating.",
                    status="active",
                    assigned_staff_id=cleaner.id if cleaner else None,
                    triggered_at=now,
                )
            )

        db.add(
            StaffTask(
                title=f"Clean & sanitize {table.table_number}",
                description=f"Zone: {table.zone}. Mark cleaned once ready for guests.",
                task_type="clean_table",
                table_id=table.id,
                assigned_to_id=cleaner.id if cleaner else None,
                priority="high",
                status="pending",
            )
        )
        table.occupied_since = None
        table.waiter_responded_at = None

    elif new_status == "available":
        table.occupied_since = None
        table.waiter_responded_at = None
        table.cleaning_since = None
        table.reserved_for = None
        table.detected_people_count = 0

        # Complete cleaning alerts & tasks if coming from needs_cleaning
        open_clean_alerts = (
            db.query(Alert)
            .filter(
                Alert.table_id == table.id,
                Alert.alert_type == "cleaning_required",
                Alert.status == "active",
            )
            .all()
        )
        for al in open_clean_alerts:
            al.status = "resolved"
            al.resolved_at = now

        pending_clean_tasks = (
            db.query(StaffTask)
            .filter(
                StaffTask.table_id == table.id,
                StaffTask.task_type == "clean_table",
                StaffTask.status != "completed",
            )
            .all()
        )
        for task in pending_clean_tasks:
            task.status = "completed"
            task.completed_at = now

        latest_session = (
            db.query(TableSession)
            .filter(TableSession.table_id == table.id, TableSession.cleaned_at.is_(None))
            .order_by(TableSession.seated_at.desc())
            .first()
        )
        if latest_session:
            latest_session.cleaned_at = now

    elif new_status == "reserved":
        table.occupied_since = None
        table.waiter_responded_at = None
        table.cleaning_since = None
        table.detected_people_count = 0
        table.reserved_for = reserved_for or "VIP Guest"

    db.commit()
    db.refresh(table)
    return table


def mark_waiter_responded(db: Session, table: RestaurantTable, staff_user: Optional[User] = None) -> RestaurantTable:
    now = datetime.now(timezone.utc)
    if table.status == "occupied" and not table.waiter_responded_at:
        table.waiter_responded_at = now

        open_session = (
            db.query(TableSession)
            .filter(TableSession.table_id == table.id, TableSession.waiter_responded_at.is_(None))
            .order_by(TableSession.seated_at.desc())
            .first()
        )
        if open_session:
            open_session.waiter_responded_at = now
            seated_at = _ensure_aware(open_session.seated_at) or now
            open_session.waiter_response_seconds = max(0, int((now - seated_at).total_seconds()))
            if staff_user and staff_user.role == "waiter":
                open_session.waiter_id = staff_user.id

    active_alerts = (
        db.query(Alert)
        .filter(
            Alert.table_id == table.id,
            Alert.alert_type == "waiter_response_overdue",
            Alert.status == "active",
        )
        .all()
    )
    for al in active_alerts:
        al.status = "resolved"
        al.resolved_at = now
        if staff_user:
            al.resolved_by = staff_user.id

    serve_tasks = (
        db.query(StaffTask)
        .filter(
            StaffTask.table_id == table.id,
            StaffTask.task_type == "serve_table",
            StaffTask.status != "completed",
        )
        .all()
    )
    for task in serve_tasks:
        task.status = "completed"
        task.completed_at = now

    db.commit()
    db.refresh(table)
    return table


def check_waiter_overdue_alerts(db: Session) -> list[Alert]:
    settings_row = get_system_settings(db)
    threshold = settings_row.waiter_alert_threshold_seconds or 300
    now = datetime.now(timezone.utc)
    newly_triggered: list[Alert] = []

    occupied_unattended = (
        db.query(RestaurantTable)
        .filter(
            RestaurantTable.status == "occupied",
            RestaurantTable.occupied_since.isnot(None),
            RestaurantTable.waiter_responded_at.is_(None),
        )
        .all()
    )

    for tbl in occupied_unattended:
        occ = _ensure_aware(tbl.occupied_since) or now
        elapsed = int((now - occ).total_seconds())
        if elapsed >= threshold:
            existing = (
                db.query(Alert)
                .filter(
                    Alert.table_id == tbl.id,
                    Alert.alert_type == "waiter_response_overdue",
                    Alert.status == "active",
                )
                .first()
            )
            mins = elapsed // 60
            secs = elapsed % 60
            if not existing:
                alert = Alert(
                    table_id=tbl.id,
                    alert_type="waiter_response_overdue",
                    severity="critical",
                    message=f"CRITICAL: {tbl.table_number} has waited {mins}m {secs:02d}s with no waiter response!",
                    status="active",
                    assigned_staff_id=tbl.assigned_waiter_id,
                    triggered_at=now,
                )
                db.add(alert)
                db.flush()
                newly_triggered.append(alert)
            else:
                existing.message = (
                    f"CRITICAL: {tbl.table_number} has waited {mins}m {secs:02d}s with no waiter response!"
                )
    if newly_triggered or occupied_unattended:
        db.commit()
    return newly_triggered
