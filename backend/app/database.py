import logging
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session
from app.config import settings

logger = logging.getLogger("smarttable.db")

Base = declarative_base()


def _build_engine():
    db_url = settings.DATABASE_URL
    if db_url.startswith("postgresql"):
        try:
            pg_engine = create_engine(db_url, pool_pre_ping=True, connect_args={"connect_timeout": 3})
            with pg_engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            logger.info("Connected to PostgreSQL database.")
            return pg_engine, "postgresql", db_url
        except Exception as exc:
            if not settings.ALLOW_SQLITE_FALLBACK:
                raise RuntimeError(f"PostgreSQL connection failed: {exc}") from exc
            logger.warning(
                "PostgreSQL unavailable (%s). Falling back to SQLite at %s",
                exc,
                settings.SQLITE_FALLBACK_URL,
            )
            sqlite_engine = create_engine(
                settings.SQLITE_FALLBACK_URL,
                connect_args={"check_same_thread": False},
            )
            return sqlite_engine, "sqlite_fallback", settings.SQLITE_FALLBACK_URL
    else:
        connect_args = {"check_same_thread": False} if db_url.startswith("sqlite") else {}
        eng = create_engine(db_url, connect_args=connect_args, pool_pre_ping=True)
        backend_name = "sqlite" if db_url.startswith("sqlite") else "custom"
        return eng, backend_name, db_url


engine, ACTIVE_DB_BACKEND, ACTIVE_DB_URL = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
