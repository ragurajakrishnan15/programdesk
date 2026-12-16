"""Underwriter referral queue: resolve referred submissions without touching the original rating."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from test_oidc import oidc  # noqa: F401  (fixture: OIDC token factory)

client = TestClient(app)

UW = {"x-api-key": "dev-underwriter-key"}
ADJ = {"x-api-key": "dev-adjuster-key"}
AUD = {"x-api-key": "dev-auditor-key"}

BASE = {"business_name": "Queue Test Bistro", "state": "TX", "business_class": "restaurant",
        "exposure": 1_000_000, "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 12}
# 3 losses meets the referral threshold of 3: referred, no factors, no indicated premium.
LOSS_REFER = {**BASE, "business_name": "Many Losses Grill", "loss_count_5y": 3}
# Tier D: base 1,000,000 * 4.5/1000 = 4,500; composite 2.5875 (5M limit, 2 losses, new business)
# so the engine indicates 4,500 * 2.5875 = 11,643.75.
TIER_D = {**BASE, "business_name": "Tier D Diner", "limit": 5_000_000, "loss_count_5y": 2,
          "years_in_business": 0}
GOOD_REASON = "Strong loss controls; priced at underwriter discretion"


def make(body, headers=UW):
    r = client.post("/api/submissions", json=body, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def resolve(sub_id, body, headers=UW):
    return client.post(f"/api/submissions/{sub_id}/resolution", json=body, headers=headers)


def approve_body(premium=9000.0):
    return {"decision": "quote", "premium": premium, "reason": GOOD_REASON}


def open_ids(headers=UW):
    return {r["id"] for r in client.get("/api/referrals", headers=headers).json()}


def test_open_queue_lists_only_referrals():
    ref, quote = make(LOSS_REFER), make(BASE)
    decline = make({**BASE, "state": "FL"})
    assert (ref["decision"], quote["decision"], decline["decision"]) == ("refer", "quote", "decline")
    ids = open_ids()
    assert ref["id"] in ids and quote["id"] not in ids and decline["id"] not in ids
    assert all(r["decision"] == "refer" and r["resolution"] is None
               for r in client.get("/api/referrals", headers=UW).json())


def test_queue_is_oldest_first():
    first, second = make(LOSS_REFER), make(LOSS_REFER)
    # Two quick API calls can share a timestamp, and equal timestamps fall back to id order.
    # Pin the times so the test checks the ordering rule, not the clock's resolution.
    from datetime import datetime, timedelta, timezone

    from app import models
    from app.db import SessionLocal
    with SessionLocal() as db:
        base = datetime(2026, 1, 1, tzinfo=timezone.utc)
        db.get(models.Submission, second["id"]).created_at = base + timedelta(seconds=1)
        db.get(models.Submission, first["id"]).created_at = base
        db.commit()
    order = [r["id"] for r in client.get("/api/referrals", headers=UW).json()]
    assert order.index(first["id"]) < order.index(second["id"])


def test_approve_with_premium_writes_resolution_and_audit_event():
    sub = make(TIER_D)
    r = resolve(sub["id"], approve_body(9000.0))
    assert r.status_code == 201
    res = r.json()
    assert res["decision"] == "quote" and res["premium"] == 9000.0
    assert res["indicated_premium"] == 11643.75
    assert res["decided_by"] == "api-key:underwriter"
    assert res["rule_version"] == sub["rule_version"]

    trail = client.get(f"/api/audit/{sub['id']}", headers=UW).json()
    event = trail[-1]
    assert event["action"] == "referral_approved"
    assert event["rule_version"] == sub["rule_version"]
    assert event["input"] == approve_body(9000.0)
    assert event["output"]["premium"] == 9000.0
    assert [e["action"] for e in trail] == ["rated", "referral_approved"]


def test_loss_count_referral_has_no_indicated_premium():
    sub = make(LOSS_REFER)
    res = resolve(sub["id"], approve_body()).json()
    assert res["indicated_premium"] is None


def test_decline_works():
    sub = make(LOSS_REFER)
    r = resolve(sub["id"], {"decision": "decline", "reason": "Loss history is outside appetite"})
    assert r.status_code == 201
    assert r.json()["decision"] == "decline" and r.json()["premium"] is None
    assert client.get(f"/api/audit/{sub['id']}", headers=UW).json()[-1]["action"] == "referral_declined"


def test_original_rating_is_unchanged_after_resolution():
    sub = make(TIER_D)
    resolve(sub["id"], approve_body(9000.0))
    after = client.get(f"/api/submissions/{sub['id']}", headers=UW).json()
    assert after["decision"] == "refer" and after["premium"] is None
    assert after["resolution"]["premium"] == 9000.0
    skip = {"resolution", "created_at", "bindable"}  # bindable follows the resolution; SQLite returns created_at without its UTC offset
    assert {k: v for k, v in after.items() if k not in skip} == {k: v for k, v in sub.items() if k not in skip}
    assert sub["resolution"] is None
    listed = next(s for s in client.get("/api/submissions", headers=UW).json() if s["id"] == sub["id"])
    assert listed["resolution"]["decision"] == "quote"


def test_resolved_leaves_open_queue_and_appears_in_resolved():
    sub = make(LOSS_REFER)
    resolve(sub["id"], approve_body())
    assert sub["id"] not in open_ids()
    resolved = client.get("/api/referrals?status=resolved", headers=UW).json()
    item = next(r for r in resolved if r["id"] == sub["id"])
    assert item["resolution"]["reason"] == GOOD_REASON


def test_unknown_status_is_422():
    assert client.get("/api/referrals?status=bogus", headers=UW).status_code == 422


def test_cannot_resolve_a_non_referral():
    quote = make(BASE)
    r = resolve(quote["id"], approve_body())
    assert r.status_code == 409


def test_cannot_resolve_twice():
    sub = make(LOSS_REFER)
    assert resolve(sub["id"], approve_body()).status_code == 201
    assert resolve(sub["id"], {"decision": "decline", "reason": "Changed my mind later"}).status_code == 409


def test_unknown_submission_is_404():
    assert resolve("0" * 32, approve_body()).status_code == 404


@pytest.mark.parametrize("body", [
    {"decision": "quote", "reason": GOOD_REASON},                         # quote without premium
    {"decision": "quote", "premium": 0, "reason": GOOD_REASON},           # non-positive premium
    {"decision": "decline", "premium": 100.0, "reason": GOOD_REASON},     # decline with premium
    {"decision": "decline", "reason": "too short"},                       # under 10 characters
    {"decision": "decline", "reason": "   short   "},                     # short after strip
    {"decision": "decline"},                                              # no reason
    {"decision": "maybe", "reason": GOOD_REASON},                         # unknown decision
    {"decision": "decline", "reason": "x" * 501},                         # over the column length
])
def test_bad_bodies_are_422(body):
    sub = make(LOSS_REFER)
    assert resolve(sub["id"], body).status_code == 422
    assert sub["id"] in open_ids()


@pytest.mark.parametrize("headers", [ADJ, AUD])
def test_only_underwriters_can_resolve(headers):
    sub = make(LOSS_REFER)
    assert resolve(sub["id"], approve_body(), headers).status_code == 403
    assert sub["id"] in open_ids()


def test_adjuster_and_auditor_can_read_queue():
    assert client.get("/api/referrals", headers=ADJ).status_code == 200
    assert client.get("/api/referrals", headers=AUD).status_code == 200


def test_cross_broker_resolution_is_404_and_queue_is_scoped(oidc):  # noqa: F811
    a_sub = client.post("/api/submissions", json=LOSS_REFER, headers=oidc(broker_id="BRK-A")).json()
    b_uw = oidc(broker_id="BRK-B")
    assert resolve(a_sub["id"], approve_body(), b_uw).status_code == 404
    assert a_sub["id"] not in open_ids(b_uw)
    assert a_sub["id"] in open_ids(oidc(broker_id="BRK-A"))
    assert a_sub["id"] in open_ids(oidc(broker_id="*"))

    ok = resolve(a_sub["id"], approve_body(), oidc(broker_id="BRK-A"))
    assert ok.status_code == 201
    assert ok.json()["decided_by"] == "underwriter@BRK-A"
    events = client.get(f"/api/audit/{a_sub['id']}", headers=oidc(role="auditor", broker_id="BRK-A")).json()
    assert events[-1]["action"] == "referral_approved"
