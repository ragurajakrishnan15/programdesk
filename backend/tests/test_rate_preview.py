"""The pricing lab's preview endpoint: the same engine, and it never writes."""

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app import models
from app.db import SessionLocal
from app.main import app
from app.rating import load_rules, rate

client = TestClient(app)
UW = {"x-api-key": "dev-underwriter-key"}
AUD = {"x-api-key": "dev-auditor-key"}

RISK = {
    "business_name": "Preview Diner",
    "state": "NY",
    "business_class": "restaurant",
    "exposure": 1_200_000,
    "limit": 1_000_000,
    "loss_count_5y": 1,
    "years_in_business": 6,
    "fire_suppression": True,
    "alarm_monitored": False,
}


def _counts():
    with SessionLocal() as db:
        return (db.scalar(select(func.count()).select_from(models.Submission)),
                db.scalar(select(func.count()).select_from(models.AuditEvent)))


def test_preview_matches_the_engine():
    res = client.post("/api/rate/preview", json=RISK, headers=UW)
    assert res.status_code == 200
    body = res.json()
    expected = rate(RISK).to_dict()
    for key in ("decision", "premium", "base_premium", "composite", "tier", "factors", "reasons", "rule_version"):
        assert body[key] == expected[key]
    assert body["exposure"] == 1_200_000
    assert "id" not in body


def test_preview_writes_nothing():
    before = _counts()
    client.post("/api/rate/preview", json=RISK, headers=UW)
    client.post("/api/rate/preview", json={**RISK, "loss_count_5y": 5}, headers=AUD)
    assert _counts() == before


def test_every_role_can_preview_and_credentials_are_required():
    assert client.post("/api/rate/preview", json=RISK, headers=AUD).status_code == 200
    assert client.post("/api/rate/preview", json=RISK).status_code == 401


def test_unknown_and_invalid_versions():
    assert client.post("/api/rate/preview", json={**RISK, "rule_version": "1999.1.1"}, headers=UW).status_code == 404
    assert client.post("/api/rate/preview", json={**RISK, "rule_version": "../x"}, headers=UW).status_code == 422


def test_preview_under_the_stored_version_reproduces_the_stored_premium():
    created = client.post("/api/submissions", json=RISK, headers=UW).json()
    again = client.post("/api/rate/preview", json={**RISK, "rule_version": created["rule_version"]}, headers=UW).json()
    assert again["premium"] == created["premium"]
    assert again["factors"] == created["factors"]
    assert again["rule_version"] == created["rule_version"]


def test_preview_reports_a_referral_with_reasons_and_no_premium():
    body = client.post("/api/rate/preview", json={**RISK, "loss_count_5y": 3}, headers=UW).json()
    assert body["decision"] == "refer"
    assert body["premium"] is None
    assert body["reasons"]
