"""The Alembic migrations are the only source of the schema, so they must match the models."""

import os
import tempfile

from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect

from app.db import Base, engine
from conftest import alembic_config


def test_database_is_at_migration_head():
    head = ScriptDirectory.from_config(alembic_config()).get_current_head()
    with engine.connect() as conn:
        assert MigrationContext.configure(conn).get_current_revision() == head


def test_models_match_migration_head():
    # Same check as `alembic check`: autogenerate against the migrated DB finds nothing to add.
    with engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)
    assert diff == []


def test_downgrade_and_upgrade_round_trip():
    # Separate throwaway SQLite file so the shared test database is untouched.
    url = f"sqlite:///{os.path.join(tempfile.mkdtemp(), 'roundtrip.db')}"
    cfg = alembic_config(url)
    eng = create_engine(url)
    try:
        command.upgrade(cfg, "head")
        assert {"submissions", "claims", "audit_events"} <= set(inspect(eng).get_table_names())
        command.downgrade(cfg, "base")
        assert set(inspect(eng).get_table_names()) <= {"alembic_version"}
        command.upgrade(cfg, "head")
        assert {"submissions", "claims", "audit_events"} <= set(inspect(eng).get_table_names())
    finally:
        eng.dispose()
