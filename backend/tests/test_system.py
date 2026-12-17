"""GET /api/system: where the data lives, with broker-scoped counts."""

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import models
from app.db import SessionLocal, engine
from app.main import app
from test_oidc import SUBMISSION, oidc  # noqa: F401  (oidc is a fixture)

client = TestClient(app)
KEY = {"x-api-key": "dev-auditor-key"}


def _counts(body):
    return {t["table"]: t["rows"] for t in body["tables"]}


def test_system_shape_and_head_revision():
    body = client.get("/api/system", headers=KEY).json()
    # Tests run on SQLite locally and on Postgres 16 in CI: check against whichever is in use.
    dialect = engine.dialect.name
    assert body["database"]["dialect"] == dialect
    assert body["database"]["version"].startswith({"sqlite": "SQLite ", "postgresql": "PostgreSQL "}[dialect])
    assert body["migration"]["up_to_date"] is True
    assert body["migration"]["revision"] == body["migration"]["head"]
    assert body["rule_version"]
    assert [t["table"] for t in body["tables"]] == [
        "submissions", "referral_resolutions", "policies", "claims", "audit_events"]
    assert len(body["latest_audit_events"]) <= 5
    for e in body["latest_audit_events"]:
        assert set(e) == {"id", "created_at", "entity_type", "action", "rule_version"}


def test_counts_match_database_for_program_wide_caller():
    client.post("/api/submissions", json=SUBMISSION, headers={"x-api-key": "dev-underwriter-key"})
    body = client.get("/api/system", headers=KEY).json()
    with SessionLocal() as db:
        assert _counts(body)["submissions"] == db.scalar(select(func.count()).select_from(models.Submission))
        assert _counts(body)["audit_events"] == db.scalar(select(func.count()).select_from(models.AuditEvent))


def test_broker_scoped_counts_differ_from_program_wide(oidc):  # noqa: F811
    for broker in ("BRK-A", "BRK-A", "BRK-B"):
        assert client.post("/api/submissions", json=SUBMISSION,
                           headers=oidc(broker_id=broker)).status_code == 201
    wide = client.get("/api/system", headers=oidc(role="auditor", broker_id="*")).json()
    only_b = client.get("/api/system", headers=oidc(role="auditor", broker_id="BRK-B")).json()
    assert _counts(only_b)["submissions"] < _counts(wide)["submissions"]
    with SessionLocal() as db:
        expected = db.scalar(select(func.count()).select_from(models.Submission)
                             .where(models.Submission.broker_id == "BRK-B"))
    assert _counts(only_b)["submissions"] == expected
    assert all(e["entity_type"] for e in only_b["latest_audit_events"])
    with SessionLocal() as db:
        ids = {e.id for e in db.scalars(select(models.AuditEvent).where(models.AuditEvent.broker_id == "BRK-B"))}
    assert {e["id"] for e in only_b["latest_audit_events"]} <= ids


def test_system_requires_credentials():
    assert client.get("/api/system").status_code == 401
