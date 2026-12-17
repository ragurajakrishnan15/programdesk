"""Submission search and the rule sheet endpoint."""

import json
import shutil

import pytest
from fastapi.testclient import TestClient

from app import rating
from app.main import app
from test_oidc import oidc  # noqa: F401  (fixture: OIDC token factory)

client = TestClient(app)
UW = {"x-api-key": "dev-underwriter-key"}
AUD = {"x-api-key": "dev-auditor-key"}

BASE = {"business_name": "x", "state": "TX", "business_class": "restaurant",
        "exposure": 1_000_000, "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 12}


def test_search_filters_pagination_and_total_header(oidc):  # noqa: F811
    uw = oidc(broker_id="BRK-SRCH")
    bodies = [
        {**BASE, "business_name": "Alpine Grill"},                                    # quote, TX
        {**BASE, "business_name": "Alpine Gym", "business_class": "fitness_center",
         "exposure": 500, "state": "NY"},                                             # quote, NY
        {**BASE, "business_name": "Bravo Grill", "loss_count_5y": 3},                 # refer
        {**BASE, "business_name": "Charlie Grill", "state": "FL"},                    # decline
    ]
    for b in bodies:
        assert client.post("/api/submissions", json=b, headers=uw).status_code == 201

    def search(qs):
        r = client.get(f"/api/submissions?{qs}", headers=uw)
        assert r.status_code == 200, r.text
        return [s["business_name"] for s in r.json()], int(r.headers["X-Total-Count"])

    assert search("") == (["Charlie Grill", "Bravo Grill", "Alpine Gym", "Alpine Grill"], 4)  # newest first
    assert search("q=ALPINE") == (["Alpine Gym", "Alpine Grill"], 2)
    assert search("q=grill&decision=quote") == (["Alpine Grill"], 1)
    assert search("decision=refer") == (["Bravo Grill"], 1)
    assert search("business_class=fitness_center") == (["Alpine Gym"], 1)
    assert search("state=ny") == (["Alpine Gym"], 1)
    # total counts the filtered set, not the page: 4 rows, pages of 2
    assert search("limit=2") == (["Charlie Grill", "Bravo Grill"], 4)
    assert search("limit=2&offset=2") == (["Alpine Gym", "Alpine Grill"], 4)
    assert search("limit=2&offset=4") == ([], 4)
    assert search("q=%25") == ([], 0)  # a literal percent sign, not a wildcard
    r = client.get("/api/submissions", headers=uw)
    assert isinstance(r.json(), list)


@pytest.mark.parametrize("qs", ["limit=0", "limit=501", "offset=-1", "decision=maybe",
                                "business_class=bakery", "state=TEXAS"])
def test_search_rejects_bad_params(qs):
    assert client.get(f"/api/submissions?{qs}", headers=UW).status_code == 422


def test_total_header_is_exposed_to_browsers():
    r = client.options("/api/submissions", headers={"Origin": "http://localhost:5173",
                                                    "Access-Control-Request-Method": "GET"})
    assert r.status_code == 200
    r = client.get("/api/submissions", headers={**UW, "Origin": "http://localhost:5173"})
    assert "x-total-count" in r.headers["access-control-expose-headers"].lower()


def test_rules_detail_current_and_versions():
    r = client.get("/api/rules/detail", headers=AUD)
    assert r.status_code == 200
    body = r.json()
    current = rating.current_version()
    assert body["current"] == current and body["version"] == current
    assert current in body["versions"]
    assert body["rules"] == rating.load_rules(current) and "classes" in body["rules"]
    assert client.get(f"/api/rules/detail?version={current}", headers=UW).json()["rules"] == body["rules"]


def test_rules_detail_unknown_invalid_and_unauthenticated():
    assert client.get("/api/rules/detail?version=9.9.9", headers=UW).status_code == 404
    bad = client.get("/api/rules/detail?version=..%2Fx", headers=UW)
    assert bad.status_code == 422 and bad.json()["detail"] == "Invalid rule version"
    assert client.get("/api/rules/detail").status_code == 401


def test_rules_detail_versions_sorted_newest_first_and_malformed_is_422(tmp_path, monkeypatch):
    current = rating.current_version()
    shutil.copy(rating.RULES_DIR / f"{current}.json", tmp_path / f"{current}.json")
    (tmp_path / "CURRENT").write_text(current)
    for v in ("2027.1.10", "2027.1.2"):  # numeric order: 2027.1.10 is newer than 2027.1.2
        rules = json.loads((tmp_path / f"{current}.json").read_text())
        (tmp_path / f"{v}.json").write_text(json.dumps({**rules, "version": v}))
    (tmp_path / "2028.1.1.json").write_text(json.dumps({"version": "2000.0.0"}))  # declares the wrong version
    monkeypatch.setattr(rating, "RULES_DIR", tmp_path)

    body = client.get("/api/rules/detail", headers=UW).json()
    assert body["versions"] == ["2028.1.1", "2027.1.10", "2027.1.2", current]
    assert client.get("/api/rules/detail?version=2027.1.10", headers=UW).json()["version"] == "2027.1.10"
    mismatch = client.get("/api/rules/detail?version=2028.1.1", headers=UW)
    assert mismatch.status_code == 422 and mismatch.json()["detail"].startswith("Rule file is invalid")
