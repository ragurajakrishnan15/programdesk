"""Deterministic claims triage: priority, routing and explainable flags.

Rules are data (see rules/<version>.json, "claims" section) so compliance can
review thresholds without a code change. Every output carries reasons.
"""

from dataclasses import asdict, dataclass, field
from datetime import date

from .rating import load_rules


def _as_date(value) -> date:
    return date.fromisoformat(value) if isinstance(value, str) else value


@dataclass
class TriageResult:
    priority: str
    route: str
    flags: list[str] = field(default_factory=list)
    reasons: list[str] = field(default_factory=list)
    rule_version: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


def triage(claim: dict, policy_limit: float | None = None, rules: dict | None = None) -> TriageResult:
    rules = rules or load_rules()
    c = rules["claims"]
    amount = float(claim["reported_amount"])
    days = (_as_date(claim["reported_date"]) - _as_date(claim["date_of_loss"])).days
    description = claim["description"].lower()
    flags: list[str] = []
    reasons: list[str] = []

    if days > c["late_report_days"]:
        flags.append("late_report")
        reasons.append(f"Reported {days} days after the loss (threshold: {c['late_report_days']})")

    if policy_limit is not None and amount > policy_limit:
        flags.append("exceeds_limit")
        reasons.append(f"Reported ${amount:,.0f} exceeds the ${policy_limit:,.0f} policy limit")

    hits = [term for term in c["suspicious_terms"] if term in description]
    if hits:
        flags.append("suspicious_language")
        reasons.append("Description contains review terms: " + ", ".join(hits))

    if amount >= c["high_severity_amount"]:
        priority = "P1"
        reasons.append(f"Amount ${amount:,.0f} is at or above the ${c['high_severity_amount']:,} severity threshold")
    elif amount >= c["medium_severity_amount"]:
        priority = "P2"
        reasons.append(f"Amount ${amount:,.0f} is at or above the ${c['medium_severity_amount']:,} severity threshold")
    else:
        priority = "P3"
        reasons.append(f"Amount ${amount:,.0f} is below the ${c['medium_severity_amount']:,} severity threshold")
    if flags and priority == "P3":
        priority = "P2"
        reasons.append("Flags raise a routine claim to P2")

    if "exceeds_limit" in flags:
        route = "coverage_review"
    elif len(flags) >= c["siu_flag_threshold"]:
        route = "siu_review"
    elif priority == "P1":
        route = "complex_claims"
    else:
        route = "standard_adjuster"
    reasons.append(f"Routed to {route}")

    return TriageResult(priority, route, flags, reasons, rules["version"])
