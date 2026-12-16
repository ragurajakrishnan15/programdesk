"""Deployment configuration helpers."""

from sqlalchemy import make_url

from app.db import database_url


def test_database_url_wins_when_set():
    assert database_url({"DATABASE_URL": "sqlite:///x.db", "PGHOST": "db"}) == "sqlite:///x.db"


def test_database_url_built_from_pg_parts_escapes_the_password():
    url = database_url({"PGHOST": "db.internal", "PGUSER": "programdesk",
                        "PGPASSWORD": "p@ss:w/rd?#", "PGDATABASE": "programdesk"})
    parsed = make_url(url)
    assert parsed.drivername == "postgresql+psycopg"
    assert parsed.host == "db.internal" and parsed.port == 5432
    assert parsed.password == "p@ss:w/rd?#"  # round-trips despite URL-special characters


def test_default_is_local_sqlite():
    assert database_url({}) == "sqlite:///./programdesk.db"
