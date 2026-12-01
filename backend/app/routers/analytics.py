from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User
from app.security import get_current_user
from app.services.analytics_ai import compute_ai_predictions, compute_analytics

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("")
def get_analytics(
    range_mode: str = Query(default="weekly", pattern="^(weekly|monthly)$"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return compute_analytics(db, range_mode=range_mode)


@router.get("/predictions")
def get_predictions(
    day_offset: int = Query(default=0, ge=0, le=7),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    return compute_ai_predictions(db, target_day_offset=day_offset)
