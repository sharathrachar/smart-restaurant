from pathlib import Path
import shutil
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session
from app.config import settings
from app.cv import OPENCV_AVAILABLE, ULTRALYTICS_AVAILABLE, camera_engine
from app.database import get_db
from app.models import CameraSource, User
from app.schemas import CameraDetectionStatus, CameraStartRequest
from app.security import get_current_user

router = APIRouter(prefix="/api/camera", tags=["camera"])


@router.get("/status", response_model=CameraDetectionStatus)
def get_camera_status(_: User = Depends(get_current_user)):
    return camera_engine.get_status()


@router.get("/capabilities")
def get_capabilities(_: User = Depends(get_current_user)):
    return {
        "opencv_available": OPENCV_AVAILABLE,
        "ultralytics_available": ULTRALYTICS_AVAILABLE,
        "yolo_loaded": camera_engine.yolo_loaded,
        "yolo_model": settings.YOLO_MODEL_PATH,
    }


@router.get("/uploads")
def list_uploaded_videos(_: User = Depends(get_current_user)):
    files = []
    for p in sorted(settings.UPLOAD_DIR.glob("*")):
        if p.is_file() and p.suffix.lower() in (".mp4", ".avi", ".mov", ".mkv", ".webm"):
            files.append({"filename": p.name, "path": str(p), "size_bytes": p.stat().st_size})
    return files


@router.post("/upload")
async def upload_cctv_video(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    ext = Path(file.filename or "video.mp4").suffix.lower()
    if ext not in (".mp4", ".avi", ".mov", ".mkv", ".webm"):
        raise HTTPException(status_code=400, detail="Unsupported video format. Use MP4, AVI, MOV, MKV, or WEBM.")

    safe_name = f"{uuid.uuid4().hex[:8]}_{Path(file.filename or 'cctv.mp4').name}"
    dest = settings.UPLOAD_DIR / safe_name
    with dest.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    cam_src = CameraSource(
        name=f"Uploaded: {file.filename}",
        source_type="upload",
        source_uri=str(dest),
        is_active=True,
        is_simulated=False,
    )
    db.add(cam_src)
    db.commit()

    status = camera_engine.start(mode="upload", source_uri=str(dest), auto_update_tables=True)
    return {"ok": True, "filename": safe_name, "path": str(dest), "status": status}


@router.post("/start", response_model=CameraDetectionStatus)
def start_camera(
    payload: CameraStartRequest,
    _: User = Depends(get_current_user),
):
    try:
        return camera_engine.start(
            mode=payload.mode,
            source_uri=payload.source_uri,
            webcam_index=payload.webcam_index,
            auto_update_tables=payload.auto_update_tables,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/stop", response_model=CameraDetectionStatus)
def stop_camera(_: User = Depends(get_current_user)):
    return camera_engine.stop()
