from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    role: str
    is_active: bool
    shift_status: str

    model_config = {"from_attributes": True}


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class StaffCreate(BaseModel):
    name: str
    email: str
    password: str = Field(min_length=4)
    role: str = Field(pattern="^(admin|manager|waiter|cleaning)$")
    shift_status: str = "on_duty"


class StaffUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = Field(default=None, pattern="^(admin|manager|waiter|cleaning)$")
    shift_status: Optional[str] = None
    is_active: Optional[bool] = None


class TableOut(BaseModel):
    id: int
    table_number: str
    zone: str
    capacity: int
    status: str
    pos_x: float
    pos_y: float
    width: float
    height: float
    camera_roi: Optional[Dict[str, float]] = None
    detected_people_count: int
    detection_source: str
    assigned_waiter_id: Optional[int] = None
    assigned_waiter_name: Optional[str] = None
    occupied_since: Optional[datetime] = None
    waiter_responded_at: Optional[datetime] = None
    cleaning_since: Optional[datetime] = None
    reserved_for: Optional[str] = None
    waiter_waiting_seconds: int = 0
    is_waiter_overdue: bool = False
    updated_at: datetime


class TableCreate(BaseModel):
    table_number: str
    zone: str = "Main Dining"
    capacity: int = Field(default=4, ge=1, le=20)
    pos_x: float = 10.0
    pos_y: float = 10.0
    width: float = 12.0
    height: float = 12.0
    camera_roi: Optional[Dict[str, float]] = None
    assigned_waiter_id: Optional[int] = None


class TableStatusUpdate(BaseModel):
    status: str = Field(pattern="^(available|occupied|needs_cleaning|reserved)$")
    party_size: Optional[int] = 2
    reserved_for: Optional[str] = None
    detection_source: str = "manual"


class TableAssignWaiter(BaseModel):
    waiter_id: Optional[int] = None


class AlertOut(BaseModel):
    id: int
    table_id: int
    table_number: str
    alert_type: str
    severity: str
    message: str
    status: str
    assigned_staff_id: Optional[int] = None
    triggered_at: datetime
    resolved_at: Optional[datetime] = None
    waiting_seconds: int = 0


class QueueCreate(BaseModel):
    customer_name: str
    party_size: int = Field(ge=1, le=20)
    phone: Optional[str] = None
    preferences: Optional[str] = None


class QueueEntryOut(BaseModel):
    id: int
    customer_name: str
    party_size: int
    phone: Optional[str] = None
    preferences: Optional[str] = None
    status: str
    recommended_table_id: Optional[int] = None
    recommended_table_number: Optional[str] = None
    recommendation_reason: Optional[str] = None
    estimated_wait_minutes: int
    joined_at: datetime
    seated_at: Optional[datetime] = None


class StaffTaskCreate(BaseModel):
    title: str
    description: Optional[str] = None
    task_type: str = Field(default="general", pattern="^(serve_table|clean_table|check_alert|seat_party|general)$")
    table_id: Optional[int] = None
    assigned_to_id: Optional[int] = None
    priority: str = Field(default="medium", pattern="^(low|medium|high|critical)$")


class StaffTaskOut(BaseModel):
    id: int
    title: str
    description: Optional[str] = None
    task_type: str
    table_id: Optional[int] = None
    table_number: Optional[str] = None
    assigned_to_id: Optional[int] = None
    assigned_to_name: Optional[str] = None
    priority: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None


class SystemSettingUpdate(BaseModel):
    restaurant_name: Optional[str] = None
    waiter_alert_threshold_seconds: Optional[int] = Field(default=None, ge=30, le=1800)
    cleaning_avg_seconds: Optional[int] = Field(default=None, ge=30, le=1800)
    ai_confidence_threshold: Optional[float] = Field(default=None, ge=0.1, le=0.95)
    auto_update_tables: Optional[bool] = None
    demo_mode_enabled: Optional[bool] = None


class SystemSettingOut(BaseModel):
    restaurant_name: str
    waiter_alert_threshold_seconds: int
    cleaning_avg_seconds: int
    ai_confidence_threshold: float
    auto_update_tables: bool
    demo_mode_enabled: bool
    active_db_backend: str
    yolo_available: bool
    opencv_available: bool


class CameraStartRequest(BaseModel):
    mode: str = Field(pattern="^(demo|upload|webcam)$")
    source_uri: Optional[str] = None
    simulate_scenario: Optional[str] = "dynamic"
    webcam_index: int = 0
    auto_update_tables: bool = True


class CameraDetectionStatus(BaseModel):
    running: bool
    mode: str
    is_simulated: bool
    source_label: str
    yolo_loaded: bool
    fps: float
    frame_count: int
    detected_people_total: int
    last_frame_at: Optional[datetime] = None
    latest_frame_jpeg_b64: Optional[str] = None
    zone_detections: List[Dict[str, Any]] = []
    status_note: str = ""
