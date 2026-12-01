from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import RestaurantTable, StaffTask, User
from app.schemas import StaffCreate, StaffTaskCreate, StaffTaskOut, StaffUpdate, UserOut
from app.security import get_current_user, hash_password, require_roles
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/staff", tags=["staff"])


def _serialize_task(task: StaffTask, table_map: dict, user_map: dict) -> StaffTaskOut:
    return StaffTaskOut(
        id=task.id,
        title=task.title,
        description=task.description,
        task_type=task.task_type,
        table_id=task.table_id,
        table_number=table_map.get(task.table_id),
        assigned_to_id=task.assigned_to_id,
        assigned_to_name=user_map.get(task.assigned_to_id),
        priority=task.priority,
        status=task.status,
        created_at=task.created_at,
        completed_at=task.completed_at,
    )


@router.get("", response_model=List[UserOut])
def list_staff(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return db.query(User).order_by(User.id.asc()).all()


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_staff(
    payload: StaffCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "manager")),
):
    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=400, detail="Email already registered")
    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        shift_status=payload.shift_status,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_staff(
    user_id: int,
    payload: StaffUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "manager")),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Staff member not found")
    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(user, field, val)
    db.commit()
    db.refresh(user)
    return user


@router.get("/tasks", response_model=List[StaffTaskOut])
def list_tasks(
    assigned_to_id: Optional[int] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(StaffTask).order_by(StaffTask.created_at.desc())
    if assigned_to_id is not None:
        q = q.filter(StaffTask.assigned_to_id == assigned_to_id)
    if status_filter:
        q = q.filter(StaffTask.status == status_filter)
    tasks = q.limit(100).all()
    table_map = {t.id: t.table_number for t in db.query(RestaurantTable).all()}
    user_map = {u.id: u.name for u in db.query(User).all()}
    return [_serialize_task(t, table_map, user_map) for t in tasks]


@router.post("/tasks", response_model=StaffTaskOut, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: StaffTaskCreate,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    task = StaffTask(**payload.model_dump(), status="pending")
    db.add(task)
    db.commit()
    db.refresh(task)
    await ws_manager.broadcast("tasks_updated", {"task_id": task.id})
    table_map = {t.id: t.table_number for t in db.query(RestaurantTable).all()}
    user_map = {u.id: u.name for u in db.query(User).all()}
    return _serialize_task(task, table_map, user_map)


@router.post("/tasks/{task_id}/complete", response_model=StaffTaskOut)
async def complete_task(
    task_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    task = db.query(StaffTask).filter(StaffTask.id == task_id).first()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    task.status = "completed"
    task.completed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(task)
    await ws_manager.broadcast("tasks_updated", {"task_id": task.id})
    table_map = {t.id: t.table_number for t in db.query(RestaurantTable).all()}
    user_map = {u.id: u.name for u in db.query(User).all()}
    return _serialize_task(task, table_map, user_map)
