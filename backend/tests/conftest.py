import os
import tempfile
from pathlib import Path

import pytest

# Use DATABASE_URL if set (CI runs against Postgres); otherwise a throwaway SQLite file.
# Must run before anything imports app.db.
_tmp = tempfile.mkdtemp()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(_tmp, 'test.db')}")
# Most API tests use the demo keys; test_oidc.py covers bearer tokens and the flag being off.
os.environ.setdefault("PD_ALLOW_API_KEYS", "1")

BACKEND_DIR = Path(__file__).resolve().parent.parent


def alembic_config(url: str | None = None):
    """An Alembic Config pointing at backend/alembic.ini, optionally at another database."""
    from alembic.config import Config

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.attributes["configure_logger"] = False
    if url:
        cfg.attributes["url"] = url
    return cfg


@pytest.fixture(scope="session", autouse=True)
def migrated_database():
    """Build the test schema the same way production does: `alembic upgrade head`."""
    from alembic import command

    command.upgrade(alembic_config(), "head")
    yield
