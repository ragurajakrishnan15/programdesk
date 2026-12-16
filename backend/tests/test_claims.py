from datetime import date

from app.claims import triage

GOOD = "Kitchen fire damaged the cooking line and dining room; fire department report on file."


def _claim(**overrides):
    base = {
        "date_of_loss": date(2026, 12, 1),
        "reported_date": date(2026, 12, 3),
        "reported_amount": 800,
        "description": "Broken walk-in cooler compressor replaced by technician.",
    }
    return {**base, **overrides}


def test_high_severity_routes_to_complex_claims():
    res = triage(_claim(reported_amount=150_000, description=GOOD))
    assert res.priority == "P1"
    assert res.route == "complex_claims"
    assert res.flags == []


def test_routine_small_claim_goes_to_standard_adjuster():
    res = triage(_claim())
    assert res.priority == "P3"
    assert res.route == "standard_adjuster"


def test_late_report_plus_suspicious_language_routes_to_siu():
    res = triage(_claim(
        date_of_loss=date(2026, 1, 1),
        reported_date=date(2026, 2, 15),
        reported_amount=12_000,
        description="Total loss of inventory, no witnesses to the event.",
    ))
    assert "late_report" in res.flags
    assert "suspicious_language" in res.flags
    assert res.route == "siu_review"
    assert res.priority == "P2"


def test_amount_over_policy_limit_routes_to_coverage_review():
    res = triage(_claim(reported_amount=1_200_000, description=GOOD), policy_limit=1_000_000)
    assert "exceeds_limit" in res.flags
    assert res.route == "coverage_review"


def test_every_triage_carries_reasons_and_rule_version():
    res = triage(_claim(reported_amount=150_000, description=GOOD))
    assert res.reasons
    assert res.rule_version
