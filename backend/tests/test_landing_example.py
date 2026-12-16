"""The landing page hero shows a real rating. This test keeps it honest: the stored
example must equal what the engine produces today for the same input and rule version."""
import json
from pathlib import Path

import pytest

from app.rating import Decision, load_rules, rate

EXAMPLE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "landing" / "heroExample.json"


def test_hero_example_matches_the_engine():
    example = json.loads(EXAMPLE.read_text())
    res = rate(example["input"], load_rules(example["rule_version"]))

    assert res.decision == Decision.QUOTE
    assert res.rule_version == example["rule_version"]
    assert [(f.name, f.multiplier, f.reason) for f in res.factors] == [
        (f["name"], f["multiplier"], f["reason"]) for f in example["factors"]
    ]
    assert res.base_premium == example["base_premium"]
    assert res.composite == example["composite"]
    assert res.tier == example["tier"]
    assert res.premium == example["premium"]


def test_hero_example_arithmetic_by_hand():
    example = json.loads(EXAMPLE.read_text())
    # Base: 2,400,000 revenue x 0.0045 = 10,800.00
    # Composite: 1.35 x 1.12 x 0.92 x 0.95 x 0.93 x 0.96 = 1.1798 (rounded to 4 places)
    # Premium: 10,800.00 x 1.1798 = 12,741.84, tier B
    assert example["base_premium"] == 10800.00
    assert example["composite"] == 1.1798
    assert example["premium"] == pytest.approx(10800.00 * 1.1798)
    assert example["premium"] == 12741.84
    assert example["tier"] == "B"
