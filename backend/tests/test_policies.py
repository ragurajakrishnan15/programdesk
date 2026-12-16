"""Binding quotes into policies: eligibility, dates, audit, and broker scoping."""

import re
from datetime import date, datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.main import _add_years, _policy_status, app
from test_oidc import oidc  # noqa: F401  (fixture: OIDC token factory)

client = TestClient(app)

UW = {"x-api-key": "dev-underwriter-key"}
ADJ = {"x-api-key": "dev-adjuster-key"}
AUD = {"x-api-key": "dev-auditor-key"}

BASE = {"business_name": "Bind Test Bistro", "state": "TX", "business_class": "restaurant",
        "exposure": 1_000_000, "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 12}
LOSS_REFER = {**BASE, "business_name": "Bind Many Losses Grill", "loss_count_5y": 3}
DECLINE = {**BASE, "business_name": "Bind Out Of Footprint", "state": "FL"}
GOOD_REASON = "Strong loss controls; priced at underwriter discretion"


def today() -> date:
    return datetime.now(timezone.utc).date()


def make(body, headers=UW):
    r = client.post("/api/submissions", json=body, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


def bind(sub_id, body=None, headers=UW):
    return client.post(f"/api/submissions/{sub_id}/bind", json=body, headers=headers)


def resolve(sub_id, body, headers=UW):
    return client.post(f"/api/submissions/{sub_id}/resolution", json=body, headers=headers)


def test_bind_a_quote():
    sub = make(BASE)
    assert sub["decision"] == "quote" and sub["bindable"] is True and sub["policy"] is None
    r = bind(sub["id"])
    assert r.status_code == 201, r.text
    pol = r.json()
    assert pol["premium"] == sub["premium"] and pol["premium_source"] == "rated"
    assert pol["tier"] == sub["tier"] and pol["rule_version"] == sub["rule_version"]
    assert pol["submission_id"] == sub["id"] and pol["business_name"] == "Bind Test Bistro"
    assert pol["bound_by"] == "api-key:underwriter" and pol["status"] == "in_force"
    assert pol["effective_date"] == today().isoformat()
    # one year later: today + 1 year (Feb 29 handled in its own test)
    assert pol["expiration_date"] == _add_years(today(), 1).isoformat()
    # PD-<effective year>-<6 uppercase hex chars of the policy id>
    assert re.fullmatch(r"PD-\d{4}-[0-9A-F]{6}", pol["policy_number"])
    assert pol["policy_number"] == f"PD-{today().year}-{pol['id'][:6].upper()}"

    after = client.get(f"/api/submissions/{sub['id']}", headers=UW).json()
    assert after["policy"] == {"id": pol["id"], "policy_number": pol["policy_number"]}
    assert after["bindable"] is False
    listed = next(s for s in client.get("/api/submissions", headers=UW).json() if s["id"] == sub["id"])
    assert listed["policy"]["id"] == pol["id"] and listed["bindable"] is False


def test_bind_writes_audit_events_on_policy_and_submission():
    sub = make(BASE)
    start = (today() + timedelta(days=5)).isoformat()
    pol = bind(sub["id"], {"effective_date": start}).json()
    for entity_id in (pol["id"], sub["id"]):
        trail = client.get(f"/api/audit/{entity_id}", headers=UW).json()
        event = trail[-1]
        assert event["action"] == "bound"
        assert event["rule_version"] == sub["rule_version"]
        assert event["input"] == {"effective_date": start}
        assert event["output"]["policy_number"] == pol["policy_number"]
    assert [e["action"] for e in client.get(f"/api/audit/{sub['id']}", headers=UW).json()] == ["rated", "bound"]


def test_bind_with_no_body_audits_null_date():
    sub = make(BASE)
    assert bind(sub["id"]).status_code == 201
    assert client.get(f"/api/audit/{sub['id']}", headers=UW).json()[-1]["input"] == {"effective_date": None}


def test_bind_approved_referral_uses_underwriter_premium():
    sub = make(LOSS_REFER)
    assert sub["bindable"] is False and bind(sub["id"]).status_code == 409  # still open
    assert resolve(sub["id"], {"decision": "quote", "premium": 9000.0, "reason": GOOD_REASON}).status_code == 201
    assert client.get(f"/api/submissions/{sub['id']}", headers=UW).json()["bindable"] is True
    pol = bind(sub["id"]).json()
    assert pol["premium"] == 9000.0 and pol["premium_source"] == "underwriter"
    assert pol["tier"] == sub["tier"]


def test_cannot_bind_decline_declined_referral_or_twice():
    assert bind(make(DECLINE)["id"]).status_code == 409
    ref = make(LOSS_REFER)
    resolve(ref["id"], {"decision": "decline", "reason": "Loss history is outside appetite"})
    r = bind(ref["id"])
    assert r.status_code == 409 and r.json()["detail"] == "Only quoted risks can be bound"

    sub = make(BASE)
    assert bind(sub["id"]).status_code == 201
    assert bind(sub["id"]).status_code == 409
    assert sum(e["action"] == "bound" for e in client.get(f"/api/audit/{sub['id']}", headers=UW).json()) == 1


@pytest.mark.parametrize("delta,ok", [(-31, False), (-30, True), (90, True), (91, False)])
def test_effective_date_window(delta, ok):
    # window: 30 days back through 90 days ahead of today (UTC), inclusive
    sub = make(BASE)
    r = bind(sub["id"], {"effective_date": (today() + timedelta(days=delta)).isoformat()})
    assert r.status_code == (201 if ok else 422)


def test_future_effective_date_is_pending_and_bad_date_is_422():
    sub = make(BASE)
    pol = bind(sub["id"], {"effective_date": (today() + timedelta(days=10)).isoformat()}).json()
    assert pol["status"] == "pending"
    assert bind(make(BASE)["id"], {"effective_date": "not-a-date"}).status_code == 422


def test_expiration_and_status_rules():
    # Feb 29 2028 + 1 year has no Feb 29, so it expires Feb 28 2029; ordinary dates move the year only.
    assert _add_years(date(2028, 2, 29), 1) == date(2029, 2, 28)
    assert _add_years(date(2026, 12, 16), 1) == date(2027, 12, 16)
    pol = SimpleNamespace(effective_date=date(2026, 1, 1), expiration_date=date(2027, 1, 1))
    assert _policy_status(pol, date(2025, 12, 31)) == "pending"
    assert _policy_status(pol, date(2026, 1, 1)) == "in_force"     # effective day counts
    assert _policy_status(pol, date(2026, 12, 31)) == "in_force"
    assert _policy_status(pol, date(2027, 1, 1)) == "expired"      # expiration day does not


@pytest.mark.parametrize("headers", [ADJ, AUD])
def test_only_underwriters_can_bind(headers):
    sub = make(BASE)
    assert bind(sub["id"], headers=headers).status_code == 403
    assert client.get(f"/api/submissions/{sub['id']}", headers=UW).json()["policy"] is None


def test_unauthenticated_and_unknown():
    assert client.post("/api/submissions/x/bind").status_code == 401
    assert bind("0" * 32).status_code == 404


def test_policy_list_search_status_and_detail():
    sub = make({**BASE, "business_name": "Zephyr Searchable Cafe"})
    pol = bind(sub["id"]).json()
    pending = bind(make({**BASE, "business_name": "Zephyr Later Cafe"})["id"],
                   {"effective_date": (today() + timedelta(days=20)).isoformat()}).json()

    by_name = client.get("/api/policies?q=zEPHYR searchable", headers=AUD).json()
    assert [p["id"] for p in by_name] == [pol["id"]]
    by_number = client.get(f"/api/policies?q={pol['policy_number'].lower()}", headers=ADJ).json()
    assert [p["id"] for p in by_number] == [pol["id"]]
    zephyr = client.get("/api/policies?q=zephyr", headers=UW).json()
    assert [p["id"] for p in zephyr] == [pending["id"], pol["id"]]  # newest first
    assert [p["id"] for p in client.get("/api/policies?q=zephyr&status=pending", headers=UW).json()] == [pending["id"]]
    assert [p["id"] for p in client.get("/api/policies?q=zephyr&status=in_force", headers=UW).json()] == [pol["id"]]
    assert client.get("/api/policies?q=zephyr&status=expired", headers=UW).json() == []
    assert client.get("/api/policies?status=bogus", headers=UW).status_code == 422

    detail = client.get(f"/api/policies/{pol['id']}", headers=AUD).json()
    assert detail["policy_number"] == pol["policy_number"]
    assert detail["submission"]["id"] == sub["id"] and "factors" in detail["submission"]
    assert detail["submission"]["policy"]["id"] == pol["id"]
    assert client.get("/api/policies/" + "0" * 32, headers=UW).status_code == 404


def test_cross_broker_bind_get_and_list_are_404_or_filtered(oidc):  # noqa: F811
    a_uw, b_uw = oidc(broker_id="BRK-POL-A"), oidc(broker_id="BRK-POL-B")
    sub = make({**BASE, "business_name": "Broker A Crossing Cafe"}, a_uw)
    assert bind(sub["id"], headers=b_uw).status_code == 404
    pol = bind(sub["id"], headers=a_uw)
    assert pol.status_code == 201 and pol.json()["bound_by"] == "underwriter@BRK-POL-A"
    pid = pol.json()["id"]
    assert client.get(f"/api/policies/{pid}", headers=b_uw).status_code == 404
    assert client.get("/api/policies", headers=b_uw).json() == []
    assert client.get("/api/policies?q=crossing", headers=b_uw).json() == []
    assert [p["id"] for p in client.get("/api/policies", headers=a_uw).json()] == [pid]
    assert pid in {p["id"] for p in client.get("/api/policies", headers=oidc(broker_id="*")).json()}
    # the bound events carry the broker, so another broker cannot read them either
    assert client.get(f"/api/audit/{pid}", headers=oidc(role="auditor", broker_id="BRK-POL-B")).json() == []
    assert len(client.get(f"/api/audit/{pid}", headers=oidc(role="auditor", broker_id="BRK-POL-A")).json()) == 1


def test_submission_view_has_exposure_and_claims_name_their_insured_and_policy():
    sub = make(BASE)
    assert sub["exposure"] == 1_000_000
    pol = bind(sub["id"]).json()
    claim = {"submission_id": sub["id"], "loss_type": "property_fire", "date_of_loss": "2026-12-01",
             "reported_date": "2026-12-02", "reported_amount": 800,
             "description": "Kitchen fire damaged the cooking line."}
    assert client.post("/api/claims", json=claim, headers=ADJ).status_code == 201
    mine = [c for c in client.get("/api/claims", headers=ADJ).json() if c["submission_id"] == sub["id"]]
    assert mine[0]["business_name"] == "Bind Test Bistro"
    assert mine[0]["policy_number"] == pol["policy_number"]
    unlinked = {**claim, "submission_id": None}
    assert client.post("/api/claims", json=unlinked, headers=ADJ).status_code == 201
    assert any(c["business_name"] is None and c["policy_number"] is None
               for c in client.get("/api/claims", headers=ADJ).json())
