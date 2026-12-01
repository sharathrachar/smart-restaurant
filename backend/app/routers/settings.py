from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.cv import OPENCV_AVAILABLE, ULTRALYTICS_AVAILABLE, camera_engine
from app.database import ACTIVE_DB_BACKEND, get_db
from app.models import User
from app.schemas import SystemSettingOut, SystemSettingUpdate
from app.security import get_current_user, require_roles
from app.services.table_engine import get_system_settings

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("", response_model=SystemSettingOut)
def read_settings(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    s = get_system_settings(db)
    return SystemSettingOut(
        restaurant_name=s.restaurant_name,
        waiter_alert_threshold_seconds=s.waiter_alert_threshold_seconds,
        cleaning_avg_seconds=s.cleaning_avg_seconds,
        ai_confidence_threshold=s.ai_confidence_threshold,
        auto_update_tables=s.auto_update_tables,
        demo_mode_enabled=s.demo_mode_enabled,
        active_db_backend=ACTIVE_DB_BACKEND,
        yolo_available=ULTRALYTICS_AVAILABLE or camera_engine.yolo_loaded,
        opencv_available=OPENCV_AVAILABLE,
    )


@router.put("", response_model=SystemSettingOut)
def update_settings(
    payload: SystemSettingUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "manager")),
):
    s = get_system_settings(db)
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(s, field, val)
    db.commit()
    db.refresh(s)
    return SystemSettingOut(
        restaurant_name=s.restaurant_name,
        waiter_alert_threshold_seconds=s.waiter_alert_threshold_seconds,
        cleaning_avg_seconds=s.cleaning_avg_seconds,
        ai_confidence_threshold=s.ai_confidence_threshold,
        auto_update_tables=s.auto_update_tables,
        demo_mode_enabled=s.demo_mode_enabled,
        active_db_backend=ACTIVE_DB_BACKEND,
        yolo_available=ULTRALYTICS_AVAILABLE or camera_engine.yolo_loaded,
        opencv_available=OPENCV_AVAILABLE,
    )
