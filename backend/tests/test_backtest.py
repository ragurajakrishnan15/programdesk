"""Pricing back-test on synthetic losses (D2). Reports only; never changes a rate."""

import pytest
from fastapi.testclient import TestClient

from app.backtest import backtest
from app.main import app
from app.synthetic_losses import expected_loss, load_world, simulate_losses

client = TestClient(app)
UW = {"x-api-key": "dev-underwriter-key"}
ADJ = {"x-api-key": "dev-adjuster-key"}


def _policy(i, premium=1000.0, tier="A", business_class="restaurant", state="TX"):
    return {"id": f"p{i}", "premium": premium, "tier": tier, "business_class": business_class, "state": state}


def test_loss_ratio_and_relativity_by_hand():
    policies = [_policy(1, tier="A"), _policy(2, tier="B")]
    claims = [{"policy_id": "p1", "amount": 300.0}, {"policy_id": "p2", "amount": 900.0}]
    # Book: 1,200 incurred / 2,000 premium = 0.60
    # Tier A: 300 / 1,000 = 0.30 -> relativity 0.30 / 0.60 = 0.50 (below book)
    # Tier B: 900 / 1,000 = 0.90 -> relativity 0.90 / 0.60 = 1.50 (above book)
    r = backtest(policies, claims, tolerance=0.15, min_claims=1)
    assert r["book"]["loss_ratio"] == pytest.approx(0.6)
    a, b = r["by_tier"]
    assert (a["segment"], a["loss_ratio"], a["relativity"], a["signal"]) == ("A", 0.3, 0.5, "below_book")
    assert (b["segment"], b["loss_ratio"], b["relativity"], b["signal"]) == ("B", 0.9, 1.5, "above_book")
    assert r["by_state"][0]["signal"] == "in_line"  # one state is the whole book


def test_thin_segments_are_low_credibility_not_flagged():
    r = backtest([_policy(1)], [{"policy_id": "p1", "amount": 5000.0}], min_claims=5)
    assert r["by_tier"][0]["signal"] == "low_credibility"


def test_empty_book():
    r = backtest([], [])
    assert r["book"]["loss_ratio"] == 0.0 and r["by_tier"] == []


def test_expected_loss_applies_planted_deviations_by_hand():
    # 1,000 premium x 0.60 base LR x NY 1.25 x power_generation 0.80 x tier C 1.30 = 780
    p = _policy(1, tier="C", business_class="power_generation", state="NY")
    assert expected_loss(p, load_world()) == pytest.approx(780.0)


def test_synthetic_losses_are_deterministic_per_seed():
    policies = [_policy(i) for i in range(200)]
    assert simulate_losses(policies, seed=7) == simulate_losses(policies, seed=7)
    assert simulate_losses(policies, seed=7) != simulate_losses(policies, seed=8)


def test_backtest_finds_the_planted_ny_deviation():
    policies = [_policy(i, state="NY" if i % 2 else "TX") for i in range(4000)]
    r = backtest(policies, simulate_losses(policies, seed=7))
    states = {row["segment"]: row for row in r["by_state"]}
    # The synthetic world runs NY 1.25x worse than its premium implies; with ~600 claims
    # per state the recovered NY/TX loss-ratio ratio should land near 1.25.
    ratio = states["NY"]["loss_ratio"] / states["TX"]["loss_ratio"]
    assert 1.1 < ratio < 1.4
    assert states["NY"]["relativity"] > 1 > states["TX"]["relativity"]


def test_api_backtest_is_labelled_synthetic_and_changes_nothing():
    sub = {"business_name": "Backtest Grill", "state": "NY", "business_class": "restaurant",
           "exposure": 1_000_000, "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 6}
    client.post("/api/submissions", json=sub, headers=UW)
    before = client.get("/api/submissions", headers=UW).json()
    r = client.get("/api/backtest", headers=UW).json()
    assert r["synthetic"] is True and "Synthetic" in r["label"]
    assert r["book"]["policies"] >= 1 and r["rule_versions"]
    assert client.get("/api/backtest", headers=UW).json() == r  # same seed, same report
    assert client.get("/api/submissions", headers=UW).json() == before  # report only


def test_api_backtest_requires_auth_and_validates_seed():
    assert client.get("/api/backtest").status_code == 401
    assert client.get("/api/backtest", headers=ADJ).status_code == 200
    assert client.get("/api/backtest?seed=-1", headers=UW).status_code == 422


def test_api_backtest_row_cap_applies_and_is_reported(monkeypatch):
    from app import main
    sub = {"business_name": "Cap Grill", "state": "NY", "business_class": "restaurant",
           "exposure": 1_000_000, "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 6}
    for _ in range(3):
        client.post("/api/submissions", json=sub, headers=UW)
    full = client.get("/api/backtest", headers=UW).json()
    assert full["truncated"] is False and full["book"]["policies"] >= 3
    monkeypatch.setattr(main, "BACKTEST_MAX_ROWS", 2)
    capped = client.get("/api/backtest", headers=UW).json()
    assert capped["truncated"] is True and capped["book"]["policies"] == 2
