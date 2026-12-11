from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "SmartTable AI"
    DATABASE_URL: str = "postgresql://smarttable:smarttable_secret@localhost:5432/smarttable"
    ALLOW_SQLITE_FALLBACK: bool = True
    SQLITE_FALLBACK_URL: str = f"sqlite:///{(BASE_DIR / 'smarttable.db').as_posix()}"

    SECRET_KEY: str = "smarttable-ai-dev-secret-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    YOLO_MODEL_PATH: str = "yolo11n.pt"
    PERSON_CONFIDENCE_THRESHOLD: float = 0.40
    WAITER_ALERT_THRESHOLD_SECONDS: int = 300
    CLEANING_AVG_SECONDS: int = 240

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"

    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    DEMO_MEDIA_DIR: Path = BASE_DIR / "demo_media"

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip().rstrip("/") for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.DEMO_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
