"""Desk summary: counts follow the work, and recent events are broker-scoped."""

from fastapi.testclient import TestClient

from app.main import app
from test_oidc import oidc  # noqa: F401  (fixture: OIDC token factory)

client = TestClient(app)

BASE = {"business_name": "Desk Test Bistro", "state": "TX", "business_class": "restaurant",
        "exposure": 1_000_000, "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 12}
LOSS_REFER = {**BASE, "business_name": "Desk Many Losses Grill", "loss_count_5y": 3}
CLAIM = {"loss_type": "property_fire", "date_of_loss": "2026-12-01", "reported_date": "2026-12-02",
         "reported_amount": 260_000.0, "description": "Kitchen fire damaged the cooking line."}


def desk(headers):
    r = client.get("/api/desk", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def test_desk_counts_follow_resolve_and_bind(oidc):  # noqa: F811
    uw = oidc(broker_id="BRK-DESK-1")
    assert {k: v for k, v in desk(uw).items() if k != "recent"} == {
        "open_referrals": 0, "quotes_to_bind": 0, "policies_in_force": 0,
        "premium_in_force": 0.0, "p1_claims": 0}

    quote = client.post("/api/submissions", json=BASE, headers=uw).json()
    ref = client.post("/api/submissions", json=LOSS_REFER, headers=uw).json()
    d = desk(uw)
    assert (d["open_referrals"], d["quotes_to_bind"]) == (1, 1)

    client.post(f"/api/submissions/{ref['id']}/resolution", headers=uw,
                json={"decision": "quote", "premium": 9000.0, "reason": "Strong loss controls here"})
    d = desk(uw)  # the approved referral is now bindable, so it joins the quote
    assert (d["open_referrals"], d["quotes_to_bind"], d["policies_in_force"]) == (0, 2, 0)

    assert client.post(f"/api/submissions/{quote['id']}/bind", headers=uw).status_code == 201
    assert client.post(f"/api/submissions/{ref['id']}/bind", headers=uw).status_code == 201
    d = desk(uw)
    assert (d["quotes_to_bind"], d["policies_in_force"]) == (0, 2)
    # premium in force = rated premium of the quote + the underwriter's 9,000.00
    assert d["premium_in_force"] == round(quote["premium"] + 9000.0, 2)

    claim = client.post("/api/claims", json={**CLAIM, "submission_id": quote["id"]},
                        headers=oidc(role="adjuster", broker_id="BRK-DESK-1"))
    assert claim.status_code == 201 and claim.json()["priority"] == "P1"
    assert desk(uw)["p1_claims"] == 1


def test_recent_events_have_summaries_and_are_newest_first(oidc):  # noqa: F811
    uw = oidc(broker_id="BRK-DESK-2")
    quote = client.post("/api/submissions", json=BASE, headers=uw).json()
    ref = client.post("/api/submissions", json=LOSS_REFER, headers=uw).json()
    client.post(f"/api/submissions/{ref['id']}/resolution", headers=uw,
                json={"decision": "quote", "premium": 128348.0, "reason": "Strong loss controls here"})
    pol = client.post(f"/api/submissions/{quote['id']}/bind", headers=uw).json()
    client.post("/api/claims", json={**CLAIM, "submission_id": quote["id"]},
                headers=oidc(role="adjuster", broker_id="BRK-DESK-2"))

    recent = desk(uw)["recent"]
    assert [e["summary"] for e in recent] == [
        "Triaged a property claim: P1, complex claims",
        f"Bound {pol['policy_number']} for Desk Test Bistro",
        "Referral approved for Desk Many Losses Grill at $128,348.00",
        "Rated Desk Many Losses Grill: refer",
        f"Rated Desk Test Bistro: quote, ${quote['premium']:,.2f}",
    ]
    assert recent[1]["entity_type"] == "submission" and recent[1]["action"] == "bound"
    assert recent[1]["rule_version"] == quote["rule_version"]
    assert {"created_at", "entity_id"} <= set(recent[0])


def test_recent_is_limited_to_twelve_and_broker_scoped(oidc):  # noqa: F811
    a, b = oidc(broker_id="BRK-DESK-3"), oidc(broker_id="BRK-DESK-4")
    for _ in range(14):
        client.post("/api/submissions", json=BASE, headers=a)
    assert len(desk(a)["recent"]) == 12
    other = desk(b)
    assert other["recent"] == [] and other["quotes_to_bind"] == 0
    program = desk(oidc(broker_id="*"))
    assert any(e["entity_id"] for e in program["recent"])
    assert program["quotes_to_bind"] >= 14


def test_desk_requires_sign_in():
    assert client.get("/api/desk").status_code == 401
