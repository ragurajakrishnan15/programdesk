"""The landing page's rating playground, premium chart and pipeline table read engineSamples.json.
This test re-rates every entry so the page can only ever show what the engine produces."""
import json
from pathlib import Path

from app.rating import Decision, load_rules, rate

SAMPLES = Path(__file__).resolve().parents[2] / "frontend" / "src" / "landing" / "engineSamples.json"


def _summary(res):
    return {
        "decision": res.decision,
        "premium": res.premium,
        "tier": res.tier,
        "composite": res.composite,
        "base_premium": res.base_premium,
        "factors": [[f.name, f.multiplier, f.reason] for f in res.factors],
        "reasons": res.reasons,
    }


def test_every_grid_rating_matches_the_engine():
    data = json.loads(SAMPLES.read_text())
    rules = load_rules(data["rule_version"])
    assert len(data["grid"]) == len(data["revenues"]) * len(data["limits"]) * len(data["losses"])
    for key, stored in data["grid"].items():
        revenue, limit, losses = (int(x) for x in key.split("|"))
        sub = {**data["base_input"], "exposure": revenue, "limit": limit, "loss_count_5y": losses}
        assert _summary(rate(sub, rules)) == stored, key


def test_pipeline_matches_the_engine_and_shows_each_decision():
    data = json.loads(SAMPLES.read_text())
    rules = load_rules(data["rule_version"])
    for row in data["pipeline"]:
        stored = {k: v for k, v in row.items() if k != "input"}
        assert _summary(rate(row["input"], rules)) == stored, row["input"]["business_name"]
    assert {row["decision"] for row in data["pipeline"]} == {Decision.QUOTE, Decision.REFER, Decision.DECLINE}


def test_playground_default_point_by_hand():
    data = json.loads(SAMPLES.read_text())
    # The playground opens at 2.5M revenue, 2M limit, no losses, the hero's other inputs (NJ restaurant):
    # base 2,500,000 x 0.0045 = 11,250.00; composite 1.35 x 1.12 x 0.92 x 0.95 x 0.93 x 0.96 = 1.1798;
    # premium 11,250.00 x 1.1798 = 13,272.75, tier B (1.0 < 1.1798 <= 1.3).
    point = data["grid"]["2500000|2000000|0"]
    assert point["base_premium"] == 11250.00
    assert point["composite"] == 1.1798
    assert point["premium"] == 13272.75
    assert point["tier"] == "B"
    # Three losses meet the referral threshold, so the engine refers without a premium.
    assert data["grid"]["2500000|2000000|3"]["decision"] == Decision.REFER
    assert data["grid"]["2500000|2000000|3"]["premium"] is None
