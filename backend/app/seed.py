from datetime import datetime, timedelta, timezone
import random
from sqlalchemy.orm import Session
from app.models import (
    Alert,
    CameraSource,
    QueueEntry,
    RestaurantTable,
    StaffTask,
    SystemSetting,
    TableSession,
    User,
)
from app.security import hash_password


def seed_database(db: Session) -> None:
    if db.query(SystemSetting).count() == 0:
        db.add(
            SystemSetting(
                restaurant_name="SmartTable Bistro",
                waiter_alert_threshold_seconds=300,
                cleaning_avg_seconds=240,
                ai_confidence_threshold=0.40,
                auto_update_tables=True,
                demo_mode_enabled=True,
            )
        )
        db.commit()

    if db.query(User).count() == 0:
        users = [
            User(
                name="Elena Vance",
                email="admin@smarttable.ai",
                password_hash=hash_password("admin123"),
                role="admin",
                shift_status="on_duty",
            ),
            User(
                name="Marcus Chen",
                email="manager@smarttable.ai",
                password_hash=hash_password("manager123"),
                role="manager",
                shift_status="on_duty",
            ),
            User(
                name="Sofia Rodriguez",
                email="waiter@smarttable.ai",
                password_hash=hash_password("waiter123"),
                role="waiter",
                shift_status="on_duty",
            ),
            User(
                name="Liam O'Connor",
                email="liam@smarttable.ai",
                password_hash=hash_password("waiter123"),
                role="waiter",
                shift_status="on_duty",
            ),
            User(
                name="Maya Patel",
                email="maya@smarttable.ai",
                password_hash=hash_password("waiter123"),
                role="waiter",
                shift_status="on_duty",
            ),
            User(
                name="Carlos Mendez",
                email="cleaning@smarttable.ai",
                password_hash=hash_password("clean123"),
                role="cleaning",
                shift_status="on_duty",
            ),
            User(
                name="Hannah Kim",
                email="hannah@smarttable.ai",
                password_hash=hash_password("clean123"),
                role="cleaning",
                shift_status="on_duty",
            ),
        ]
        db.add_all(users)
        db.commit()

    waiters = db.query(User).filter(User.role == "waiter").all()
    cleaners = db.query(User).filter(User.role == "cleaning").all()
    w1 = waiters[0].id if len(waiters) > 0 else None
    w2 = waiters[1].id if len(waiters) > 1 else w1
    w3 = waiters[2].id if len(waiters) > 2 else w1
    c1 = cleaners[0].id if len(cleaners) > 0 else None

    now = datetime.now(timezone.utc)

    if db.query(RestaurantTable).count() == 0:
        # 12 tables laid out cleanly on a 100x100 floor plan + 4x3 camera ROI grid
        table_specs = [
            # Row 1: Window View
            ("T-01", "Window View", 2, "occupied", 6, 8, 16, 18, {"x1": 0.04, "y1": 0.08, "x2": 0.26, "y2": 0.34}, 2, "demo_simulated", w1, now - timedelta(minutes=6, seconds=20), None, None, None),
            ("T-02", "Window View", 2, "available", 28, 8, 16, 18, {"x1": 0.28, "y1": 0.08, "x2": 0.50, "y2": 0.34}, 0, "demo_simulated", w1, None, None, None, None),
            ("T-03", "Window View", 4, "occupied", 52, 8, 18, 18, {"x1": 0.52, "y1": 0.08, "x2": 0.74, "y2": 0.34}, 4, "demo_simulated", w2, now - timedelta(minutes=18), now - timedelta(minutes=16, seconds=40), None, None),
            ("T-04", "Window View", 4, "reserved", 76, 8, 18, 18, {"x1": 0.76, "y1": 0.08, "x2": 0.96, "y2": 0.34}, 0, "manual", w2, None, None, None, "Dr. Nair (8:30 PM)"),
            # Row 2: Main Dining
            ("T-05", "Main Dining", 4, "needs_cleaning", 6, 38, 18, 20, {"x1": 0.04, "y1": 0.37, "x2": 0.26, "y2": 0.65}, 0, "demo_simulated", w1, None, None, now - timedelta(minutes=3), None),
            ("T-06", "Main Dining", 6, "occupied", 29, 38, 20, 20, {"x1": 0.28, "y1": 0.37, "x2": 0.50, "y2": 0.65}, 5, "demo_simulated", w2, now - timedelta(minutes=26), now - timedelta(minutes=24, seconds=30), None, None),
            ("T-07", "Main Dining", 4, "available", 54, 38, 18, 20, {"x1": 0.52, "y1": 0.37, "x2": 0.74, "y2": 0.65}, 0, "demo_simulated", w3, None, None, None, None),
            ("T-08", "Main Dining", 6, "occupied", 76, 38, 18, 20, {"x1": 0.76, "y1": 0.37, "x2": 0.96, "y2": 0.65}, 4, "demo_simulated", w3, now - timedelta(minutes=2, seconds=40), None, None, None),
            # Row 3: Patio & VIP Lounge
            ("T-09", "Patio", 2, "available", 6, 70, 16, 18, {"x1": 0.04, "y1": 0.68, "x2": 0.26, "y2": 0.94}, 0, "demo_simulated", w1, None, None, None, None),
            ("T-10", "Patio", 4, "needs_cleaning", 28, 70, 18, 18, {"x1": 0.28, "y1": 0.68, "x2": 0.50, "y2": 0.94}, 0, "demo_simulated", w3, None, None, now - timedelta(minutes=1, seconds=50), None),
            ("T-11", "VIP Lounge", 8, "occupied", 52, 70, 20, 20, {"x1": 0.52, "y1": 0.68, "x2": 0.74, "y2": 0.94}, 6, "demo_simulated", w2, now - timedelta(minutes=42), now - timedelta(minutes=40, seconds=15), None, None),
            ("T-12", "VIP Lounge", 6, "reserved", 76, 70, 18, 20, {"x1": 0.76, "y1": 0.68, "x2": 0.96, "y2": 0.94}, 0, "manual", w3, None, None, None, "Apex Tech Team"),
        ]
        for spec in table_specs:
            (
                t_num, zone, cap, status, px, py, w, h, roi,
                people, src, waiter_id, occ_since, resp_at, clean_since, res_for,
            ) = spec
            db.add(
                RestaurantTable(
                    table_number=t_num,
                    zone=zone,
                    capacity=cap,
                    status=status,
                    pos_x=px,
                    pos_y=py,
                    width=w,
                    height=h,
                    camera_roi=roi,
                    detected_people_count=people,
                    detection_source=src,
                    assigned_waiter_id=waiter_id,
                    occupied_since=occ_since,
                    waiter_responded_at=resp_at,
                    cleaning_since=clean_since,
                    reserved_for=res_for,
                )
            )
        db.commit()

    tables = {t.table_number: t for t in db.query(RestaurantTable).all()}

    if db.query(Alert).count() == 0:
        t01 = tables.get("T-01")
        t05 = tables.get("T-05")
        t10 = tables.get("T-10")
        if t01:
            db.add(
                Alert(
                    table_id=t01.id,
                    alert_type="waiter_response_overdue",
                    severity="critical",
                    message="Table T-01 has been occupied for over 5 minutes with no waiter response.",
                    status="active",
                    assigned_staff_id=w1,
                    triggered_at=now - timedelta(minutes=1, seconds=20),
                )
            )
        if t05:
            db.add(
                Alert(
                    table_id=t05.id,
                    alert_type="cleaning_required",
                    severity="warning",
                    message="Customers vacated Table T-05. Needs cleaning before seating next guests.",
                    status="active",
                    assigned_staff_id=c1,
                    triggered_at=now - timedelta(minutes=3),
                )
            )
        if t10:
            db.add(
                Alert(
                    table_id=t10.id,
                    alert_type="cleaning_required",
                    severity="warning",
                    message="Table T-10 marked Needs Cleaning.",
                    status="active",
                    assigned_staff_id=c1,
                    triggered_at=now - timedelta(minutes=1, seconds=50),
                )
            )
        db.commit()

    if db.query(QueueEntry).count() == 0:
        db.add_all(
            [
                QueueEntry(
                    customer_name="Aarav Sharma",
                    party_size=2,
                    phone="+1 555-0142",
                    preferences="Window View",
                    status="waiting",
                    recommended_table_id=tables["T-02"].id if "T-02" in tables else None,
                    estimated_wait_minutes=0,
                    joined_at=now - timedelta(minutes=4),
                ),
                QueueEntry(
                    customer_name="Rachel Green",
                    party_size=4,
                    phone="+1 555-0188",
                    preferences="Main Dining",
                    status="waiting",
                    recommended_table_id=tables["T-07"].id if "T-07" in tables else None,
                    estimated_wait_minutes=0,
                    joined_at=now - timedelta(minutes=7),
                ),
                QueueEntry(
                    customer_name="David Kim & Family",
                    party_size=6,
                    phone="+1 555-0193",
                    preferences="Quiet booth",
                    status="waiting",
                    recommended_table_id=tables["T-06"].id if "T-06" in tables else None,
                    estimated_wait_minutes=14,
                    joined_at=now - timedelta(minutes=11),
                ),
            ]
        )
        db.commit()

    if db.query(StaffTask).count() == 0:
        db.add_all(
            [
                StaffTask(
                    title="Greet & take order at T-01",
                    description="Critical alert: guests waiting >5 min without waiter check-in.",
                    task_type="serve_table",
                    table_id=tables["T-01"].id if "T-01" in tables else None,
                    assigned_to_id=w1,
                    priority="critical",
                    status="pending",
                ),
                StaffTask(
                    title="Sanitize & reset Table T-05",
                    description="Guests vacated 3 minutes ago. Wipe surface & replace menus.",
                    task_type="clean_table",
                    table_id=tables["T-05"].id if "T-05" in tables else None,
                    assigned_to_id=c1,
                    priority="high",
                    status="pending",
                ),
                StaffTask(
                    title="Clear Patio Table T-10",
                    description="Clear glassware and reset place settings.",
                    task_type="clean_table",
                    table_id=tables["T-10"].id if "T-10" in tables else None,
                    assigned_to_id=cleaners[1].id if len(cleaners) > 1 else c1,
                    priority="medium",
                    status="pending",
                ),
                StaffTask(
                    title="Welcome party at Table T-08",
                    description="4 guests just seated via AI detection.",
                    task_type="serve_table",
                    table_id=tables["T-08"].id if "T-08" in tables else None,
                    assigned_to_id=w3,
                    priority="medium",
                    status="pending",
                ),
                StaffTask(
                    title="Prep VIP Table T-12 for Apex Tech",
                    description="Reservation at 8:45 PM for 6 guests.",
                    task_type="seat_party",
                    table_id=tables["T-12"].id if "T-12" in tables else None,
                    assigned_to_id=w3,
                    priority="low",
                    status="completed",
                    completed_at=now - timedelta(minutes=20),
                ),
            ]
        )
        db.commit()

    if db.query(CameraSource).count() == 0:
        db.add(
            CameraSource(
                name="Main Floor Overhead Demo Feed",
                source_type="demo",
                source_uri="demo://restaurant_floor",
                is_active=True,
                is_simulated=True,
                last_frame_at=now,
            )
        )
        db.commit()

    if db.query(TableSession).count() == 0:
        rng = random.Random(42)
        all_tables = list(tables.values())
        sessions_to_add = []
        # Generate 28 days of realistic restaurant occupancy history
        peak_hours = [12, 13, 14, 18, 19, 20, 21]
        all_hours = [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]
        for day_offset in range(1, 29):
            day_base = (now - timedelta(days=day_offset)).replace(hour=0, minute=0, second=0, microsecond=0)
            is_weekend = day_base.weekday() >= 4
            num_sessions = rng.randint(24, 34) if is_weekend else rng.randint(15, 23)
            for _ in range(num_sessions):
                tbl = rng.choice(all_tables)
                hr = rng.choice(peak_hours if rng.random() < 0.72 else all_hours)
                minute = rng.randint(0, 55)
                seated_at = day_base + timedelta(hours=hr, minutes=minute)
                wait_sec = rng.randint(120, 960) if hr in (13, 19, 20) else rng.randint(0, 360)
                resp_sec = rng.randint(45, 290)
                if rng.random() < 0.10:
                    resp_sec = rng.randint(310, 480)
                occ_sec = rng.randint(1800, 4200)
                clean_sec = rng.randint(140, 320)
                waiter = rng.choice(waiters) if waiters else None
                sessions_to_add.append(
                    TableSession(
                        table_id=tbl.id,
                        party_size=min(tbl.capacity, rng.randint(2, tbl.capacity)),
                        waiter_id=waiter.id if waiter else None,
                        seated_at=seated_at,
                        waiter_responded_at=seated_at + timedelta(seconds=resp_sec),
                        vacated_at=seated_at + timedelta(seconds=occ_sec),
                        cleaned_at=seated_at + timedelta(seconds=occ_sec + clean_sec),
                        wait_duration_seconds=wait_sec,
                        occupancy_duration_seconds=occ_sec,
                        waiter_response_seconds=resp_sec,
                        detection_source="ai_yolo" if rng.random() < 0.8 else "manual",
                    )
                )
        db.add_all(sessions_to_add)
        db.commit()
