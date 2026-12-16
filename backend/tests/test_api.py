from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

UW = {"x-api-key": "dev-underwriter-key"}
ADJ = {"x-api-key": "dev-adjuster-key"}
AUD = {"x-api-key": "dev-auditor-key"}

SUBMISSION = {
    "business_name": "Harbor Grill",
    "state": "NY",
    "business_class": "restaurant",
    "exposure": 1_200_000,
    "limit": 1_000_000,
    "loss_count_5y": 0,
    "years_in_business": 6,
    "fire_suppression": True,
    "alarm_monitored": True,
}

CLAIM = {
    "loss_type": "property_fire",
    "date_of_loss": "2026-12-01",
    "reported_date": "2026-12-02",
    "reported_amount": 150_000,
    "description": "Kitchen fire damaged the cooking line and dining room.",
}


def test_health_and_rules_are_public():
    assert client.get("/api/health").json()["rule_version"]
    assert "restaurant" in client.get("/api/rules").json()["classes"]


def test_missing_or_bad_key_is_401():
    assert client.get("/api/claims").status_code == 401
    assert client.get("/api/claims", headers={"x-api-key": "nope"}).status_code == 401


def test_roles_are_enforced():
    # adjusters cannot rate risks; underwriters cannot triage claims; auditors are read-only
    assert client.post("/api/submissions", json=SUBMISSION, headers=ADJ).status_code == 403
    assert client.post("/api/claims", json=CLAIM, headers=UW).status_code == 403
    assert client.post("/api/submissions", json=SUBMISSION, headers=AUD).status_code == 403
    assert client.get("/api/claims", headers=AUD).status_code == 200


def test_submission_is_rated_and_audited():
    r = client.post("/api/submissions", json=SUBMISSION, headers=UW)
    assert r.status_code == 201
    body = r.json()
    assert body["decision"] == "quote"
    assert body["premium"] > 0
    assert any(f["name"] == "fire_suppression" for f in body["factors"])

    trail = client.get(f"/api/audit/{body['id']}", headers=AUD).json()
    assert trail[0]["action"] == "rated"
    assert trail[0]["rule_version"] == body["rule_version"]


def test_invalid_limit_is_rejected():
    r = client.post("/api/submissions", json={**SUBMISSION, "limit": 3_000_000}, headers=UW)
    assert r.status_code == 422


def test_batch_rating_summarises_decisions():
    items = [SUBMISSION, {**SUBMISSION, "state": "WY"}, {**SUBMISSION, "loss_count_5y": 4}]
    r = client.post("/api/submissions/batch", json={"items": items}, headers=UW)
    assert r.status_code == 201
    body = r.json()
    assert body["count"] == 3
    assert body["quote"] == 1 and body["decline"] == 1 and body["refer"] == 1
    assert len(body["ids"]) == 3


def test_claim_against_quoted_submission_uses_its_limit():
    sub = client.post("/api/submissions", json=SUBMISSION, headers=UW).json()
    r = client.post("/api/claims", json={**CLAIM, "submission_id": sub["id"], "reported_amount": 1_200_000},
                    headers=ADJ)
    assert r.status_code == 201
    assert r.json()["route"] == "coverage_review"


def test_claim_with_unknown_submission_is_404():
    r = client.post("/api/claims", json={**CLAIM, "submission_id": "does-not-exist"}, headers=ADJ)
    assert r.status_code == 404


def test_claims_queue_sorted_by_priority():
    client.post("/api/claims", json={**CLAIM, "reported_amount": 500}, headers=ADJ)
    priorities = [c["priority"] for c in client.get("/api/claims", headers=ADJ).json()]
    assert priorities == sorted(priorities)


def test_portfolio_summary_shape():
    client.post("/api/submissions", json=SUBMISSION, headers=UW)
    p = client.get("/api/portfolio", headers=AUD).json()
    assert p["submissions"] >= 1
    assert 0 <= p["quote_rate"] <= 1
    assert "restaurant" in p["by_class"]
    assert p["written_premium"] >= 0
