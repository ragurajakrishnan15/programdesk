import pytest

from app.rating import Decision, load_rules, rate

BASE = {
    "business_name": "Test Bistro",
    "state": "TX",
    "business_class": "restaurant",
    "exposure": 1_000_000,
    "limit": 1_000_000,
    "loss_count_5y": 0,
    "years_in_business": 12,
    "fire_suppression": False,
    "alarm_monitored": False,
}


def _with(**overrides):
    return {**BASE, **overrides}


def test_baseline_restaurant_quote():
    # 1,000,000 x 0.0045 = 4,500 base; factors: limit 1.0 x TX 1.0 x losses 0.92 x tenure 0.95
    res = rate(BASE)
    assert res.decision == Decision.QUOTE
    assert res.base_premium == pytest.approx(4500.0)
    assert res.composite == pytest.approx(0.874)
    assert res.premium == pytest.approx(3933.0)
    assert res.tier == "A"
    assert res.risk_score == 44


def test_credits_stack_multiplicatively():
    res = rate(_with(fire_suppression=True, alarm_monitored=True))
    names = [f.name for f in res.factors]
    assert "fire_suppression" in names and "alarm" in names
    assert res.composite == pytest.approx(0.7803)
    assert res.premium == pytest.approx(3511.35)


def test_every_factor_has_a_reason():
    res = rate(_with(fire_suppression=True, alarm_monitored=True))
    assert all(f.reason for f in res.factors)
    assert res.reasons


def test_three_losses_refers_to_underwriter():
    res = rate(_with(loss_count_5y=3))
    assert res.decision == Decision.REFER
    assert res.premium is None


def test_out_of_footprint_state_declines():
    res = rate(_with(state="WY"))
    assert res.decision == Decision.DECLINE
    assert "footprint" in res.reasons[0]


def test_out_of_appetite_class_declines():
    res = rate(_with(business_class="nightclub"))
    assert res.decision == Decision.DECLINE


def test_unoffered_limit_declines():
    res = rate(_with(limit=10_000_000))
    assert res.decision == Decision.DECLINE


def test_minimum_premium_applies_to_small_risks():
    res = rate(_with(business_class="fitness_center", exposure=10))
    assert res.decision == Decision.QUOTE
    assert res.premium == load_rules()["minimum_premium"]
    assert any("Minimum premium" in r for r in res.reasons)


def test_high_composite_goes_to_tier_d_referral():
    # 50 MW power risk, 5M limit, NY, 2 losses, under-2-year business
    res = rate({**BASE, "business_class": "power_generation", "exposure": 50, "state": "NY",
                "limit": 5_000_000, "loss_count_5y": 2, "years_in_business": 1})
    assert res.composite > 1.6
    assert res.decision == Decision.REFER


def test_rating_is_deterministic():
    assert rate(BASE).to_dict() == rate(BASE).to_dict()
