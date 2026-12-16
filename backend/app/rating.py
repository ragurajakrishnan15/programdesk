"""Explainable commercial property rating engine.

Every multiplier is a named factor with a human-readable reason, so an
underwriter (or auditor) can see exactly why a premium came out the way it did.
Rules live in a versioned JSON file; the version is stamped on every decision.
"""

import json
import math
import re
from dataclasses import asdict, dataclass, field
from functools import lru_cache
from pathlib import Path

# One file per rule version (rules/<version>.json), never edited once a decision
# has used it. rules/CURRENT names the version that new decisions use.
RULES_DIR = Path(__file__).parent / "rules"
_VERSION_RE = re.compile(r"[0-9A-Za-z][0-9A-Za-z._-]*")


class Decision:
    QUOTE = "quote"
    REFER = "refer"
    DECLINE = "decline"


def current_version(rules_dir: Path | str | None = None) -> str:
    """The rule version new decisions use, read from rules/CURRENT."""
    return (Path(rules_dir or RULES_DIR) / "CURRENT").read_text().strip()


@lru_cache(maxsize=None)
def _read(path: str) -> dict:
    return json.loads(Path(path).read_text())


def load_rules(version: str | None = None, rules_dir: Path | str | None = None) -> dict:
    """Load a rule set by version; with no version, the current one.

    Passing a decision's stored rule_version reproduces that decision exactly,
    even after newer rule versions have been added.
    """
    folder = Path(rules_dir or RULES_DIR)
    version = version or current_version(folder)
    if not _VERSION_RE.fullmatch(version):
        raise ValueError(f"Invalid rule version {version!r}")
    path = folder / f"{version}.json"
    if not path.is_file():
        raise LookupError(f"No rule file for version {version}")
    rules = _read(str(path))
    if rules["version"] != version:
        raise ValueError(f"{path.name} declares version {rules['version']}, expected {version}")
    return rules


@dataclass
class Factor:
    name: str
    multiplier: float
    reason: str


@dataclass
class RatingResult:
    decision: str
    rule_version: str
    base_premium: float | None = None
    premium: float | None = None
    tier: str | None = None
    composite: float | None = None
    risk_score: int | None = None
    factors: list[Factor] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


def _tenure_band(years: int, rules: dict) -> dict:
    for band in rules["years_in_business"]:
        if years >= band["min"] and (band["max"] is None or years <= band["max"]):
            return band
    raise ValueError(f"No tenure band covers {years} years")


def rate(sub: dict, rules: dict | None = None) -> RatingResult:
    """Rate a submission. Pure function: same input and rules always give the same output."""
    rules = rules or load_rules()
    version = rules["version"]
    state = sub["state"].upper()
    cls = rules["classes"].get(sub["business_class"])

    # Appetite checks come first: these never reach pricing.
    if cls is None:
        return RatingResult(Decision.DECLINE, version,
                            reasons=[f"Class '{sub['business_class']}' is outside appetite"])
    if state not in rules["footprint_states"]:
        return RatingResult(Decision.DECLINE, version,
                            reasons=[f"{state} is outside the program footprint"])
    limit_key = str(sub["limit"])
    if limit_key not in rules["limit_factors"]:
        return RatingResult(Decision.DECLINE, version,
                            reasons=[f"A ${int(sub['limit']):,} limit is not offered"])

    losses = sub["loss_count_5y"]
    max_losses = rules["max_loss_count_before_referral"]
    if losses >= max_losses:
        return RatingResult(Decision.REFER, version,
                            reasons=[f"{losses} losses in 5 years meets the referral threshold of {max_losses}"])

    base = round(sub["exposure"] * cls["rate_per_unit"], 2)
    factors = [
        Factor("limit", rules["limit_factors"][limit_key], f"${int(sub['limit']):,} limit"),
        Factor("territory", rules["state_factors"].get(state, 1.0), f"{state} territory"),
        Factor("loss_history", rules["loss_history_factors"][str(losses)], f"{losses} losses in 5 years"),
    ]
    tenure = _tenure_band(sub["years_in_business"], rules)
    factors.append(Factor("tenure", tenure["factor"], f"Business age: {tenure['label']}"))
    if sub.get("fire_suppression") and cls["fire_suppression_credit"] < 1:
        factors.append(Factor("fire_suppression", cls["fire_suppression_credit"],
                              "Fire suppression system credit"))
    if sub.get("alarm_monitored"):
        factors.append(Factor("alarm", rules["alarm_monitored_credit"], "Monitored alarm credit"))

    composite = round(math.prod(f.multiplier for f in factors), 4)
    tier = next((t["tier"] for t in rules["tiers"] if composite <= t["max_composite"]), "D")
    risk_score = min(100, round(composite * 50))  # 50 is neutral; higher means riskier

    if tier == "D":
        return RatingResult(Decision.REFER, version, base_premium=base, tier=tier,
                            composite=composite, risk_score=risk_score, factors=factors,
                            reasons=[f"Composite factor {composite} is above the C-tier ceiling; underwriter review required"])

    premium = round(base * composite, 2)
    exposure = int(sub["exposure"]) if float(sub["exposure"]).is_integer() else sub["exposure"]
    reasons = [
        f"Base premium ${base:,.2f}: {exposure:,} {cls['exposure_label'].lower()} "
        f"x rate {cls['rate_per_unit']}",
        f"Composite factor {composite} places the risk in tier {tier}",
    ]
    if premium < rules["minimum_premium"]:
        reasons.append(f"Minimum premium of ${rules['minimum_premium']:,} applied")
        premium = rules["minimum_premium"]

    return RatingResult(Decision.QUOTE, version, base_premium=base, premium=float(premium),
                        tier=tier, composite=composite, risk_score=risk_score,
                        factors=factors, reasons=reasons)
