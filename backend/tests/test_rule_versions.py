"""Principle 2: every decision can be reproduced from its stored rule version.

Rule files live in app/rules/<version>.json and are never edited once used.
rules/CURRENT names the version new decisions use.
"""

import json
import shutil

import pytest
from fastapi.testclient import TestClient

from app import models
from app.claims import triage
from app.db import SessionLocal
from app.main import app
from app.rating import RULES_DIR, current_version, load_rules, rate

client = TestClient(app)
UW = {"x-api-key": "dev-underwriter-key"}
ADJ = {"x-api-key": "dev-adjuster-key"}

SUBMISSION = {
    "business_name": "Replay Diner",
    "state": "TX",
    "business_class": "restaurant",
    "exposure": 1_000_000,
    "limit": 1_000_000,
    "loss_count_5y": 0,
    "years_in_business": 12,
    "fire_suppression": False,
    "alarm_monitored": False,
}


def test_every_rule_file_declares_its_own_version():
    files = sorted(RULES_DIR.glob("*.json"))
    assert files, "no rule files found"
    for path in files:
        assert json.loads(path.read_text())["version"] == path.stem
    assert (RULES_DIR / f"{current_version()}.json").is_file()


def test_stored_submission_rerates_to_the_same_result_under_its_version():
    body = client.post("/api/submissions", json=SUBMISSION, headers=UW).json()
    with SessionLocal() as db:
        rec = db.get(models.Submission, body["id"])
        replay = rate(rec.payload, load_rules(rec.rule_version))
    assert replay.rule_version == rec.rule_version
    assert replay.premium == rec.premium  # exact, not approximate
    assert replay.to_dict() == rec.result


def test_stored_claim_retriages_to_the_same_result_under_its_version():
    claim = {
        "loss_type": "property_fire",
        "date_of_loss": "2026-12-01",
        "reported_date": "2026-12-02",
        "reported_amount": 150_000,
        "description": "Kitchen fire damaged the cooking line.",
    }
    body = client.post("/api/claims", json=claim, headers=ADJ).json()
    with SessionLocal() as db:
        rec = db.get(models.Claim, body["id"])
        replay = triage(rec.payload, policy_limit=None, rules=load_rules(rec.rule_version))
    assert replay.to_dict() == rec.result


def test_old_decisions_stay_reproducible_after_a_new_version_ships(tmp_path):
    # A hypothetical future version with a different TX factor. This is test
    # data only; the real rule files are not touched.
    shutil.copy(RULES_DIR / "2026.12.1.json", tmp_path / "2026.12.1.json")
    future = json.loads((RULES_DIR / "2026.12.1.json").read_text())
    future["version"] = "2099.01.1"
    future["state_factors"]["TX"] = 1.10
    (tmp_path / "2099.01.1.json").write_text(json.dumps(future))
    (tmp_path / "CURRENT").write_text("2099.01.1\n")

    old = rate(SUBMISSION, load_rules("2026.12.1", rules_dir=tmp_path))
    new = rate(SUBMISSION, load_rules(rules_dir=tmp_path))

    # 2026.12.1: base 1,000,000 x 0.0045 = 4,500; composite 1.0 x 1.0 x 0.92 x 0.95 = 0.874
    #            premium 4,500 x 0.874 = 3,933.00
    assert old.rule_version == "2026.12.1"
    assert old.premium == pytest.approx(3933.0)
    # 2099.01.1: composite 1.0 x 1.10 x 0.92 x 0.95 = 0.9614; premium 4,500 x 0.9614 = 4,326.30
    assert new.rule_version == "2099.01.1"
    assert new.premium == pytest.approx(4326.30)

    # Re-running the old decision under its stored version still gives the old answer.
    assert rate(SUBMISSION, load_rules(old.rule_version, rules_dir=tmp_path)).to_dict() == old.to_dict()


def test_unknown_or_malformed_versions_are_rejected(tmp_path):
    with pytest.raises(LookupError):
        load_rules("1999.01.1")
    with pytest.raises(ValueError):
        load_rules("../secrets")
    with pytest.raises(ValueError):
        load_rules("2026.12.1\n")  # a trailing newline must not slip past the pattern
    (tmp_path / "2026.12.9.json").write_text(json.dumps({"version": "2026.12.1"}))
    with pytest.raises(ValueError):
        load_rules("2026.12.9", rules_dir=tmp_path)
