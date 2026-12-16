import os

from sqlalchemy import URL, create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


def database_url(env: dict | None = None) -> str:
    """DATABASE_URL if set; else a Postgres URL from PGHOST/PGUSER/PGPASSWORD/PGDATABASE
    (how the AWS deployment passes RDS credentials, so the password never has to be
    hand-escaped into a URL); else local SQLite."""
    env = os.environ if env is None else env
    if env.get("DATABASE_URL"):
        return env["DATABASE_URL"]
    if env.get("PGHOST"):
        return URL.create(
            "postgresql+psycopg",
            username=env.get("PGUSER"),
            password=env.get("PGPASSWORD"),
            host=env["PGHOST"],
            port=int(env.get("PGPORT", "5432")),
            database=env.get("PGDATABASE", "programdesk"),
        ).render_as_string(hide_password=False)
    return "sqlite:///./programdesk.db"


DATABASE_URL = database_url()
_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(DATABASE_URL, connect_args=_connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
