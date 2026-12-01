from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    email = Column(String(160), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(32), nullable=False, default="waiter")  # admin, manager, waiter, cleaning
    is_active = Column(Boolean, nullable=False, default=True)
    shift_status = Column(String(32), nullable=False, default="on_duty")
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    assigned_tables = relationship("RestaurantTable", back_populates="assigned_waiter")
    tasks = relationship("StaffTask", back_populates="assigned_to")


class RestaurantTable(Base):
    __tablename__ = "restaurant_tables"

    id = Column(Integer, primary_key=True, index=True)
    table_number = Column(String(20), unique=True, nullable=False, index=True)
    zone = Column(String(64), nullable=False, default="Main Dining")
    capacity = Column(Integer, nullable=False, default=4)
    # available, occupied, needs_cleaning, reserved
    status = Column(String(32), nullable=False, default="available", index=True)

    # Floor plan layout (percentages 0..100 for responsive rendering)
    pos_x = Column(Float, nullable=False, default=10.0)
    pos_y = Column(Float, nullable=False, default=10.0)
    width = Column(Float, nullable=False, default=12.0)
    height = Column(Float, nullable=False, default=12.0)

    # Camera normalized zone ROI: {"x1": 0.05, "y1": 0.1, "x2": 0.3, "y2": 0.45}
    camera_roi = Column(JSON, nullable=True)
    detected_people_count = Column(Integer, nullable=False, default=0)
    # manual, ai_yolo, demo_simulated
    detection_source = Column(String(32), nullable=False, default="manual")

    assigned_waiter_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    occupied_since = Column(DateTime(timezone=True), nullable=True)
    waiter_responded_at = Column(DateTime(timezone=True), nullable=True)
    cleaning_since = Column(DateTime(timezone=True), nullable=True)
    reserved_for = Column(String(120), nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    assigned_waiter = relationship("User", back_populates="assigned_tables")
    alerts = relationship("Alert", back_populates="table", cascade="all, delete-orphan")
    sessions = relationship("TableSession", back_populates="table", cascade="all, delete-orphan")


class Alert(Base):
    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    table_id = Column(Integer, ForeignKey("restaurant_tables.id", ondelete="CASCADE"), nullable=False)
    # waiter_response_overdue, cleaning_required, ai_anomaly, queue_ready
    alert_type = Column(String(48), nullable=False, index=True)
    # info, warning, critical
    severity = Column(String(24), nullable=False, default="warning")
    message = Column(Text, nullable=False)
    # active, resolved
    status = Column(String(24), nullable=False, default="active", index=True)
    assigned_staff_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    triggered_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    resolved_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    table = relationship("RestaurantTable", back_populates="alerts")


class QueueEntry(Base):
    __tablename__ = "queue_entries"

    id = Column(Integer, primary_key=True, index=True)
    customer_name = Column(String(120), nullable=False)
    party_size = Column(Integer, nullable=False, default=2)
    phone = Column(String(40), nullable=True)
    preferences = Column(String(120), nullable=True)
    # waiting, seated, cancelled, no_show
    status = Column(String(24), nullable=False, default="waiting", index=True)
    recommended_table_id = Column(Integer, ForeignKey("restaurant_tables.id", ondelete="SET NULL"), nullable=True)
    estimated_wait_minutes = Column(Integer, nullable=False, default=10)
    joined_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    seated_at = Column(DateTime(timezone=True), nullable=True)


class StaffTask(Base):
    __tablename__ = "staff_tasks"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False)
    description = Column(Text, nullable=True)
    # serve_table, clean_table, check_alert, seat_party, general
    task_type = Column(String(32), nullable=False, default="general")
    table_id = Column(Integer, ForeignKey("restaurant_tables.id", ondelete="CASCADE"), nullable=True)
    assigned_to_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    # low, medium, high, critical
    priority = Column(String(24), nullable=False, default="medium")
    # pending, in_progress, completed
    status = Column(String(24), nullable=False, default="pending", index=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    assigned_to = relationship("User", back_populates="tasks")


class TableSession(Base):
    __tablename__ = "table_sessions"

    id = Column(Integer, primary_key=True, index=True)
    table_id = Column(Integer, ForeignKey("restaurant_tables.id", ondelete="CASCADE"), nullable=False, index=True)
    party_size = Column(Integer, nullable=False, default=2)
    waiter_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    seated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
    waiter_responded_at = Column(DateTime(timezone=True), nullable=True)
    vacated_at = Column(DateTime(timezone=True), nullable=True)
    cleaned_at = Column(DateTime(timezone=True), nullable=True)
    wait_duration_seconds = Column(Integer, nullable=False, default=0)
    occupancy_duration_seconds = Column(Integer, nullable=False, default=0)
    waiter_response_seconds = Column(Integer, nullable=True)
    detection_source = Column(String(32), nullable=False, default="manual")

    table = relationship("RestaurantTable", back_populates="sessions")


class CameraSource(Base):
    __tablename__ = "camera_sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    source_type = Column(String(32), nullable=False, default="demo")  # demo, upload, webcam, rtsp
    source_uri = Column(String(255), nullable=False)
    is_active = Column(Boolean, nullable=False, default=False)
    is_simulated = Column(Boolean, nullable=False, default=False)
    last_frame_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    restaurant_name = Column(String(160), nullable=False, default="SmartTable Bistro")
    waiter_alert_threshold_seconds = Column(Integer, nullable=False, default=300)
    cleaning_avg_seconds = Column(Integer, nullable=False, default=240)
    ai_confidence_threshold = Column(Float, nullable=False, default=0.40)
    auto_update_tables = Column(Boolean, nullable=False, default=True)
    demo_mode_enabled = Column(Boolean, nullable=False, default=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)
