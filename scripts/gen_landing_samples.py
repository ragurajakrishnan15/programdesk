"""Write frontend/src/landing/engineSamples.json: real engine ratings behind the landing page demos.

The landing page has no API access when signed out, so its rating playground, premium chart and
pipeline table read this file. Every number in it comes from app.rating.rate under one rule
version; backend/tests/test_landing_samples.py re-rates every entry so the file cannot drift.

Run from the repo root:  python scripts/gen_landing_samples.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.rating import load_rules, rate  # noqa: E402

OUT = ROOT / "frontend" / "src" / "landing" / "engineSamples.json"
HERO = json.loads((ROOT / "frontend" / "src" / "landing" / "heroExample.json").read_text())

REVENUES = [1_000_000 + 500_000 * i for i in range(12)]  # 1.0M to 6.5M
LIMITS = [1_000_000, 2_000_000, 5_000_000]
LOSSES = [0, 1, 2, 3]

# Fictional risks for the pipeline table, chosen to show each decision the engine can make.
PIPELINE = [
    {**HERO["input"]},
    {"business_name": "Copper Kettle Taqueria", "business_class": "restaurant", "state": "TX", "exposure": 1_150_000,
     "limit": 1_000_000, "loss_count_5y": 1, "years_in_business": 4, "fire_suppression": True, "alarm_monitored": False},
    {"business_name": "Lakeshore Strength Lab", "business_class": "fitness_center", "state": "OH", "exposure": 946,
     "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 24, "fire_suppression": False, "alarm_monitored": True},
    {"business_name": "Granite Fork Power Co-op", "business_class": "power_generation", "state": "IL", "exposure": 40,
     "limit": 5_000_000, "loss_count_5y": 3, "years_in_business": 11, "fire_suppression": True, "alarm_monitored": True},
    {"business_name": "Palm Row Bistro", "business_class": "restaurant", "state": "FL", "exposure": 900_000,
     "limit": 1_000_000, "loss_count_5y": 0, "years_in_business": 6, "fire_suppression": False, "alarm_monitored": False},
]


def summary(res) -> dict:
    return {
        "decision": res.decision,
        "premium": res.premium,
        "tier": res.tier,
        "composite": res.composite,
        "base_premium": res.base_premium,
        "factors": [[f.name, f.multiplier, f.reason] for f in res.factors],
        "reasons": res.reasons,
    }


def main() -> None:
    version = HERO["rule_version"]
    rules = load_rules(version)
    base = {k: v for k, v in HERO["input"].items() if k not in ("exposure", "limit", "loss_count_5y")}
    grid = {}
    for revenue in REVENUES:
        for limit in LIMITS:
            for losses in LOSSES:
                sub = {**base, "exposure": revenue, "limit": limit, "loss_count_5y": losses}
                grid[f"{revenue}|{limit}|{losses}"] = summary(rate(sub, rules))
    data = {
        "rule_version": version,
        "base_input": base,
        "revenues": REVENUES,
        "limits": LIMITS,
        "losses": LOSSES,
        "grid": grid,
        "pipeline": [{"input": sub, **summary(rate(sub, rules))} for sub in PIPELINE],
    }
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", newline="\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(grid)} grid ratings, {len(PIPELINE)} pipeline risks")


if __name__ == "__main__":
    main()
