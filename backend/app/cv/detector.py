import base64
from datetime import datetime, timezone
import importlib.util
import logging
import math
from pathlib import Path
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

try:
    import cv2
    import numpy as np
    OPENCV_AVAILABLE = True
except Exception:
    cv2 = None  # type: ignore
    np = None  # type: ignore
    OPENCV_AVAILABLE = False

YOLO = None  # type: ignore
ULTRALYTICS_AVAILABLE = importlib.util.find_spec("ultralytics") is not None

from app.config import settings
from app.database import SessionLocal
from app.models import RestaurantTable
from app.services.queue_predictor import refresh_queue_recommendations
from app.services.table_engine import (
    get_system_settings,
    serialize_table,
    transition_table_status,
)
from app.services.ws_manager import ws_manager

logger = logging.getLogger("smarttable.cv")


class CameraMonitorEngine:
    """Manages CCTV video extraction, YOLOv11 person detection, zone association, and Demo Mode."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()

        self.running: bool = False
        self.mode: str = "demo"  # demo, upload, webcam
        self.is_simulated: bool = True
        self.source_label: str = "Demo Restaurant Floor Feed"
        self.source_uri: str = "demo://restaurant_floor"
        self.auto_update_tables: bool = True

        self.yolo_model: Any = None
        self.yolo_loaded: bool = False
        self.hog_detector: Any = None
        self.status_note: str = "Ready. Start Demo Mode or upload a CCTV video."

        self.fps: float = 0.0
        self.frame_count: int = 0
        self.detected_people_total: int = 0
        self.last_frame_at: Optional[datetime] = None
        self.latest_frame_jpeg_b64: Optional[str] = None
        self.zone_detections: List[Dict[str, Any]] = []

        # Hysteresis counters per table_id to prevent flickering
        self._present_streak: Dict[int, int] = {}
        self._empty_streak: Dict[int, int] = {}

        # Demo state for simulated customers sitting & leaving
        self._demo_phase: float = 0.0

    def _ensure_yolo_loaded(self) -> bool:
        if self.yolo_loaded and self.yolo_model is not None:
            return True
        if not ULTRALYTICS_AVAILABLE:
            self.status_note = "Ultralytics not installed; using OpenCV fallback."
            return False
        try:
            from ultralytics import YOLO as UltralyticsYOLO

            self.yolo_model = UltralyticsYOLO(settings.YOLO_MODEL_PATH)
            self.yolo_loaded = True
            return True
        except Exception as exc:
            logger.warning("Could not load YOLOv11 (%s): %s", settings.YOLO_MODEL_PATH, exc)
            self.status_note = f"YOLOv11 weights unavailable ({exc}); using OpenCV HOG fallback."
            if OPENCV_AVAILABLE and self.hog_detector is None:
                hog = cv2.HOGDescriptor()
                hog.setSVMDetector(cv2.HOGDescriptor_getDefaultPeopleDetector())
                self.hog_detector = hog
            return False

    def ensure_demo_video_file(self) -> Optional[Path]:
        """Generate a clean synthetic sample CCTV MP4 in demo_media if OpenCV is available."""
        if not OPENCV_AVAILABLE:
            return None
        demo_path = settings.DEMO_MEDIA_DIR / "sample_restaurant_cctv.mp4"
        if demo_path.exists() and demo_path.stat().st_size > 10_000:
            return demo_path

        width, height = 960, 540
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(str(demo_path), fourcc, 10.0, (width, height))
        if not writer.isOpened():
            return None

        db = SessionLocal()
        try:
            tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
            table_rois = [
                (t.table_number, t.camera_roi or {"x1": 0.1, "y1": 0.1, "x2": 0.3, "y2": 0.3})
                for t in tables
            ]
        finally:
            db.close()

        for frame_idx in range(120):
            frame = self._render_synthetic_restaurant_frame(width, height, table_rois, frame_idx / 10.0)
            writer.write(frame)
        writer.release()
        return demo_path

    def _render_synthetic_restaurant_frame(
        self,
        width: int,
        height: int,
        table_rois: List[Tuple[str, Dict[str, float]]],
        t_sec: float,
    ):
        frame = np.full((height, width, 3), (24, 32, 48), dtype=np.uint8)
        # Subtle floor tile grid
        for gx in range(0, width, 48):
            cv2.line(frame, (gx, 0), (gx, height), (34, 44, 64), 1)
        for gy in range(0, height, 48):
            cv2.line(frame, (0, gy), (width, gy), (34, 44, 64), 1)

        # Simulated scenario cycles across tables
        for idx, (t_num, roi) in enumerate(table_rois):
            x1 = int(roi["x1"] * width)
            y1 = int(roi["y1"] * height)
            x2 = int(roi["x2"] * width)
            y2 = int(roi["y2"] * height)
            cx, cy = (x1 + x2) // 2, (y1 + y2) // 2

            # Table surface
            tw = max(44, int((x2 - x1) * 0.48))
            th = max(32, int((y2 - y1) * 0.42))
            cv2.rectangle(
                frame,
                (cx - tw // 2, cy - th // 2),
                (cx + tw // 2, cy + th // 2),
                (92, 76, 62),
                -1,
            )
            cv2.rectangle(
                frame,
                (cx - tw // 2, cy - th // 2),
                (cx + tw // 2, cy + th // 2),
                (148, 128, 108),
                2,
            )

            # Determine simulated seated guests in this demo feed
            cycle = (t_sec * 0.25 + idx * 0.8) % 6.0
            has_guests = (idx in (0, 2, 5, 7, 10)) or (idx in (1, 6, 8) and cycle < 3.2)
            if has_guests:
                offsets = [(-tw // 2 - 14, 0), (tw // 2 + 14, 0)]
                if idx % 2 == 0:
                    offsets.extend([(0, -th // 2 - 12), (0, th // 2 + 12)])
                for ox, oy in offsets:
                    px = cx + ox + int(2 * math.sin(t_sec * 2 + idx))
                    py = cy + oy + int(2 * math.cos(t_sec * 2 + idx))
                    cv2.circle(frame, (px, py), 10, (56, 189, 248), -1)
                    cv2.circle(frame, (px, py), 11, (224, 242, 254), 1)

        return frame

    def start(
        self,
        mode: str,
        source_uri: Optional[str] = None,
        webcam_index: int = 0,
        auto_update_tables: bool = True,
    ) -> Dict[str, Any]:
        self.stop()
        self._stop_event.clear()

        with self._lock:
            self.mode = mode
            self.auto_update_tables = auto_update_tables
            self.frame_count = 0
            self._present_streak.clear()
            self._empty_streak.clear()

            if mode == "demo":
                self.is_simulated = True
                self.source_label = "Demo Mode (Simulated Restaurant Feed)"
                self.source_uri = "demo://restaurant_floor"
                self.status_note = "Running Demo Mode with simulated customer occupancy (clearly labeled as simulated)."
            elif mode == "upload":
                if not source_uri or not Path(source_uri).exists():
                    raise FileNotFoundError(f"Uploaded video not found: {source_uri}")
                self.is_simulated = False
                self.source_label = f"Uploaded CCTV: {Path(source_uri).name}"
                self.source_uri = str(source_uri)
                self.status_note = "Processing uploaded CCTV video with OpenCV + YOLOv11."
            elif mode == "webcam":
                self.is_simulated = False
                self.source_label = f"Live Webcam #{webcam_index}"
                self.source_uri = str(webcam_index)
                self.status_note = f"Capturing live camera #{webcam_index} with OpenCV + YOLOv11."

            self.running = True

        self._thread = threading.Thread(target=self._run_loop, daemon=True, name="SmartTableCVLoop")
        self._thread.start()
        return self.get_status()

    def stop(self) -> Dict[str, Any]:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=2.5)
        with self._lock:
            self.running = False
            self.fps = 0.0
            if self.mode == "demo":
                self.status_note = "Demo feed paused."
            else:
                self.status_note = "Camera stream stopped."
        return self.get_status()

    def get_status(self) -> Dict[str, Any]:
        with self._lock:
            return {
                "running": self.running,
                "mode": self.mode,
                "is_simulated": self.is_simulated,
                "source_label": self.source_label,
                "yolo_loaded": self.yolo_loaded,
                "fps": round(self.fps, 1),
                "frame_count": self.frame_count,
                "detected_people_total": self.detected_people_total,
                "last_frame_at": self.last_frame_at,
                "latest_frame_jpeg_b64": self.latest_frame_jpeg_b64,
                "zone_detections": list(self.zone_detections),
                "status_note": self.status_note,
            }

    def _detect_people_real(self, frame, conf_threshold: float) -> List[Tuple[int, int, int, int, float]]:
        """Run YOLOv11 (or OpenCV HOG fallback) on a BGR frame. Returns [(x1, y1, x2, y2, conf)]."""
        boxes: List[Tuple[int, int, int, int, float]] = []
        if self._ensure_yolo_loaded():
            results = self.yolo_model.predict(frame, classes=[0], conf=conf_threshold, verbose=False)
            for res in results:
                if res.boxes is None:
                    continue
                for box in res.boxes:
                    xyxy = box.xyxy[0].tolist()
                    conf = float(box.conf[0])
                    boxes.append((int(xyxy[0]), int(xyxy[1]), int(xyxy[2]), int(xyxy[3]), conf))
            return boxes

        if self.hog_detector is not None:
            rects, weights = self.hog_detector.detectMultiScale(
                frame, winStride=(8, 8), padding=(4, 4), scale=1.05
            )
            for (x, y, w, h), wt in zip(rects, weights):
                score = float(wt[0]) if hasattr(wt, "__len__") else float(wt)
                if score >= 0.3:
                    boxes.append((int(x), int(y), int(x + w), int(y + h), min(0.95, score)))
        return boxes

    def _simulate_demo_detections(
        self, width: int, height: int, tables: List[RestaurantTable], elapsed: float
    ) -> List[Tuple[int, int, int, int, float]]:
        boxes: List[Tuple[int, int, int, int, float]] = []
        for idx, tbl in enumerate(tables):
            roi = tbl.camera_roi or {"x1": 0.05, "y1": 0.05, "x2": 0.25, "y2": 0.25}
            x1 = int(roi["x1"] * width)
            y1 = int(roi["y1"] * height)
            x2 = int(roi["x2"] * width)
            y2 = int(roi["y2"] * height)
            cx, cy = (x1 + x2) // 2, (y1 + y2) // 2

            # Match demo visual state: stable tables + 2 dynamic tables cycling
            cycle = (elapsed * 0.25 + idx * 0.8) % 6.0
            has_guests = (idx in (0, 2, 5, 7, 10)) or (idx in (1, 6, 8) and cycle < 3.2)
            if has_guests:
                count = min(tbl.capacity, 4 if idx % 2 == 0 else 2)
                for p in range(count):
                    dx = -28 if p % 2 == 0 else 28
                    dy = -18 if p < 2 else 18
                    bx1 = max(x1 + 4, cx + dx - 14)
                    by1 = max(y1 + 4, cy + dy - 18)
                    bx2 = min(x2 - 4, cx + dx + 14)
                    by2 = min(y2 - 4, cy + dy + 18)
                    boxes.append((bx1, by1, bx2, by2, 0.92))
        return boxes

    def _process_zone_association(
        self,
        frame,
        tables: List[RestaurantTable],
        person_boxes: List[Tuple[int, int, int, int, float]],
        is_simulated: bool,
        auto_update: bool,
        db,
    ) -> List[Dict[str, Any]]:
        height, width = frame.shape[:2]
        zone_summary: List[Dict[str, Any]] = []
        changed_tables = False
        src_tag = "demo_simulated" if is_simulated else "ai_yolo"

        # Draw person bounding boxes
        for (px1, py1, px2, py2, conf) in person_boxes:
            color = (56, 189, 248) if is_simulated else (34, 197, 94)
            cv2.rectangle(frame, (px1, py1), (px2, py2), color, 2)
            label = f"{'SIM' if is_simulated else 'YOLOv11'} Person {conf:.2f}"
            cv2.putText(frame, label, (px1, max(14, py1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.42, color, 1)

        status_colors = {
            "available": (34, 197, 94),
            "occupied": (68, 68, 239),
            "needs_cleaning": (22, 115, 249),
            "reserved": (246, 130, 59),
        }

        for tbl in tables:
            roi = tbl.camera_roi
            if not roi:
                continue
            zx1 = int(roi["x1"] * width)
            zy1 = int(roi["y1"] * height)
            zx2 = int(roi["x2"] * width)
            zy2 = int(roi["y2"] * height)

            count_in_zone = 0
            for (px1, py1, px2, py2, _) in person_boxes:
                pcx = (px1 + px2) // 2
                pcy = (py1 + py2) // 2
                if zx1 <= pcx <= zx2 and zy1 <= pcy <= zy2:
                    count_in_zone += 1

            # Update table occupancy hysteresis
            if count_in_zone > 0:
                self._present_streak[tbl.id] = self._present_streak.get(tbl.id, 0) + 1
                self._empty_streak[tbl.id] = 0
            else:
                self._empty_streak[tbl.id] = self._empty_streak.get(tbl.id, 0) + 1
                self._present_streak[tbl.id] = 0

            if auto_update:
                if tbl.status in ("available", "reserved") and self._present_streak[tbl.id] >= 3:
                    transition_table_status(
                        db,
                        tbl,
                        "occupied",
                        party_size=max(1, count_in_zone),
                        detection_source=src_tag,
                        detected_people=count_in_zone,
                    )
                    changed_tables = True
                elif tbl.status == "occupied" and self._empty_streak[tbl.id] >= 4:
                    transition_table_status(
                        db,
                        tbl,
                        "needs_cleaning",
                        detection_source=src_tag,
                        detected_people=0,
                    )
                    changed_tables = True
                elif tbl.detected_people_count != count_in_zone:
                    tbl.detected_people_count = count_in_zone
                    tbl.detection_source = src_tag
                    db.commit()

            box_color = status_colors.get(tbl.status, (200, 200, 200))
            cv2.rectangle(frame, (zx1, zy1), (zx2, zy2), box_color, 2)
            cv2.putText(
                frame,
                f"{tbl.table_number} ({tbl.status.replace('_', ' ')}) [{count_in_zone}]",
                (zx1 + 4, zy1 + 18),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.45,
                (255, 255, 255),
                1,
            )
            zone_summary.append(
                {
                    "table_id": tbl.id,
                    "table_number": tbl.table_number,
                    "status": tbl.status,
                    "people_detected": count_in_zone,
                    "source": src_tag,
                }
            )

        # Draw clear header badge distinguishing Demo vs Live AI
        banner_color = (24, 100, 200) if is_simulated else (22, 163, 74)
        banner_text = (
            "DEMO MODE (SIMULATED OCCUPANCY - NO PHYSICAL CCTV)"
            if is_simulated
            else f"LIVE AI DETECTION ({'YOLOv11' if self.yolo_loaded else 'OpenCV HOG'})"
        )
        cv2.rectangle(frame, (0, 0), (width, 28), banner_color, -1)
        cv2.putText(frame, banner_text, (12, 19), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (255, 255, 255), 2)

        if changed_tables:
            refresh_queue_recommendations(db)
            settings_row = get_system_settings(db)
            payload_tables = [
                serialize_table(t, settings_row.waiter_alert_threshold_seconds).model_dump(mode="json")
                for t in db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()
            ]
            ws_manager.broadcast_sync("tables_snapshot", {"tables": payload_tables})

        return zone_summary

    def _run_loop(self) -> None:
        if not OPENCV_AVAILABLE:
            with self._lock:
                self.status_note = "OpenCV is not installed on this server."
                self.running = False
            return

        cap = None
        if self.mode == "upload":
            cap = cv2.VideoCapture(self.source_uri)
        elif self.mode == "webcam":
            idx = int(self.source_uri) if self.source_uri.isdigit() else 0
            cap = cv2.VideoCapture(idx)
            if not cap.isOpened():
                with self._lock:
                    self.running = False
                    self.status_note = f"Unable to open webcam #{idx}. Switch to Demo Mode or upload a video."
                return

        start_ts = time.time()
        last_fps_ts = start_ts

        try:
            while not self._stop_event.is_set():
                loop_start = time.time()
                db = SessionLocal()
                try:
                    settings_row = get_system_settings(db)
                    tables = db.query(RestaurantTable).order_by(RestaurantTable.id.asc()).all()

                    if self.mode == "demo":
                        elapsed = time.time() - start_ts
                        table_rois = [
                            (t.table_number, t.camera_roi or {"x1": 0.05, "y1": 0.05, "x2": 0.25, "y2": 0.25})
                            for t in tables
                        ]
                        frame = self._render_synthetic_restaurant_frame(960, 540, table_rois, elapsed)
                        boxes = self._simulate_demo_detections(960, 540, tables, elapsed)
                    else:
                        ok, frame = cap.read() if cap is not None else (False, None)
                        if not ok or frame is None:
                            if self.mode == "upload" and cap is not None:
                                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                                continue
                            with self._lock:
                                self.status_note = "Camera frame read failed."
                            break
                        frame = cv2.resize(frame, (960, 540))
                        boxes = self._detect_people_real(frame, settings_row.ai_confidence_threshold or 0.40)

                    zones = self._process_zone_association(
                        frame,
                        tables,
                        boxes,
                        is_simulated=self.is_simulated,
                        auto_update=self.auto_update_tables,
                        db=db,
                    )

                    ok_enc, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 75])
                    b64 = base64.b64encode(buf.tobytes()).decode("ascii") if ok_enc else None

                    now = datetime.now(timezone.utc)
                    dt = max(0.001, time.time() - last_fps_ts)
                    last_fps_ts = time.time()

                    with self._lock:
                        self.frame_count += 1
                        self.fps = 1.0 / dt
                        self.detected_people_total = len(boxes)
                        self.last_frame_at = now
                        self.latest_frame_jpeg_b64 = b64
                        self.zone_detections = zones

                    ws_manager.broadcast_sync(
                        "camera_frame",
                        {
                            "mode": self.mode,
                            "is_simulated": self.is_simulated,
                            "frame_count": self.frame_count,
                            "fps": round(self.fps, 1),
                            "detected_people_total": len(boxes),
                            "zone_detections": zones,
                            "latest_frame_jpeg_b64": b64,
                            "yolo_loaded": self.yolo_loaded,
                        },
                    )
                finally:
                    db.close()

                # Target ~4 FPS for clean CPU usage and smooth WebSocket delivery
                elapsed_step = time.time() - loop_start
                sleep_time = max(0.05, 0.25 - elapsed_step)
                self._stop_event.wait(sleep_time)
        finally:
            if cap is not None:
                cap.release()
            with self._lock:
                self.running = False


camera_engine = CameraMonitorEngine()
