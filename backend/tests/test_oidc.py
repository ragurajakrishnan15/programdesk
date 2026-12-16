"""OIDC bearer tokens, the demo-key flag, and per-broker data scoping.

Tokens are signed with a throwaway RSA key generated here. The JWKS fetch is stubbed
(PyJWKClient.fetch_data) so the real validation path runs with no network.
"""

import json
import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

ISSUER = "http://oidc.test/programdesk"
AUDIENCE = "programdesk-api"

SUBMISSION = {
    "business_name": "Scoped Bistro",
    "state": "TX",
    "business_class": "restaurant",
    "exposure": 1_000_000,
    "limit": 1_000_000,
    "loss_count_5y": 0,
    "years_in_business": 12,
}
CLAIM = {
    "loss_type": "property_fire",
    "date_of_loss": "2026-12-01",
    "reported_date": "2026-12-02",
    "reported_amount": 20_000,
    "description": "Small kitchen fire, cooking line only.",
}


def _keypair(kid: str):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(key.public_key()))
    jwk.update({"kid": kid, "use": "sig", "alg": "RS256"})
    return key, jwk


@pytest.fixture
def oidc(monkeypatch):
    """Configure the app for OIDC and return a token factory."""
    key, jwk = _keypair("test-key")
    monkeypatch.setattr(jwt.PyJWKClient, "fetch_data", lambda self: {"keys": [jwk]})
    monkeypatch.setenv("OIDC_ISSUER", ISSUER)
    # A fresh URL per test so the app's cached JWKS client is not reused across keys.
    monkeypatch.setenv("OIDC_JWKS_URL", f"{ISSUER}/jwks?t={uuid.uuid4().hex}")
    monkeypatch.setenv("OIDC_AUDIENCE", AUDIENCE)

    def token(role="underwriter", broker_id="BRK-A", signing_key=key, kid="test-key", **overrides):
        claims = {"iss": ISSUER, "aud": AUDIENCE, "sub": f"{role}@{broker_id}",
                  "exp": int(time.time()) + 300, "role": role, "broker_id": broker_id}
        claims.update(overrides)
        claims = {k: v for k, v in claims.items() if v is not None}
        raw = jwt.encode(claims, signing_key, algorithm="RS256", headers={"kid": kid})
        return {"Authorization": f"Bearer {raw}"}

    return token


# --- authentication (401) -------------------------------------------------------

def test_valid_token_is_accepted(oidc):
    assert client.get("/api/submissions", headers=oidc()).status_code == 200


@pytest.mark.parametrize("overrides", [
    {"exp": int(time.time()) - 60},          # expired
    {"iss": "http://evil.test/programdesk"},  # wrong issuer
    {"aud": "some-other-api"},                # wrong audience
    {"sub": None},                            # no subject
])
def test_bad_claims_are_401(oidc, overrides):
    assert client.get("/api/submissions", headers=oidc(**overrides)).status_code == 401


def test_token_signed_by_unknown_key_is_401(oidc):
    other, _ = _keypair("test-key")  # same kid, different key: signature must fail
    assert client.get("/api/submissions", headers=oidc(signing_key=other)).status_code == 401


def test_unsigned_or_garbage_token_is_401(oidc):
    unsigned = jwt.encode({"iss": ISSUER, "aud": AUDIENCE, "sub": "x", "exp": int(time.time()) + 300,
                           "role": "underwriter", "broker_id": "*"}, None, algorithm="none")
    for raw in (unsigned, "not-a-jwt"):
        resp = client.get("/api/submissions", headers={"Authorization": f"Bearer {raw}"})
        assert resp.status_code == 401


def test_bearer_tokens_refused_when_oidc_not_configured(oidc, monkeypatch):
    headers = oidc()
    monkeypatch.delenv("OIDC_ISSUER")
    assert client.get("/api/submissions", headers=headers).status_code == 401


def test_demo_keys_only_work_behind_the_flag(monkeypatch):
    key = {"x-api-key": "dev-underwriter-key"}
    monkeypatch.setenv("PD_ALLOW_API_KEYS", "1")
    assert client.get("/api/submissions", headers=key).status_code == 200
    monkeypatch.setenv("PD_ALLOW_API_KEYS", "0")
    assert client.get("/api/submissions", headers=key).status_code == 401
    monkeypatch.delenv("PD_ALLOW_API_KEYS")
    assert client.get("/api/submissions", headers=key).status_code == 401


# --- authorization (403) --------------------------------------------------------

def test_token_without_broker_claim_is_403(oidc):
    assert client.get("/api/submissions", headers=oidc(broker_id=None)).status_code == 403


def test_token_with_unknown_role_is_403(oidc):
    assert client.get("/api/submissions", headers=oidc(role="admin")).status_code == 403


def test_role_permissions_apply_to_tokens(oidc):
    assert client.post("/api/submissions", json=SUBMISSION, headers=oidc(role="auditor")).status_code == 403
    assert client.post("/api/claims", json=CLAIM, headers=oidc(role="underwriter")).status_code == 403


def test_scoped_caller_cannot_write_for_another_broker(oidc):
    body = {**SUBMISSION, "broker_id": "BRK-B"}
    assert client.post("/api/submissions", json=body, headers=oidc(broker_id="BRK-A")).status_code == 403


# --- per-broker isolation -------------------------------------------------------

def test_broker_a_can_never_read_broker_b_data(oidc):
    uw_a, adj_a = oidc(broker_id="BRK-A"), oidc(role="adjuster", broker_id="BRK-A")
    uw_b, adj_b = oidc(broker_id="BRK-B"), oidc(role="adjuster", broker_id="BRK-B")
    staff = oidc(role="auditor", broker_id="*")

    sub_a = client.post("/api/submissions", json=SUBMISSION, headers=uw_a).json()
    assert sub_a["broker_id"] == "BRK-A"
    claim_a = client.post("/api/claims", json={**CLAIM, "submission_id": sub_a["id"]}, headers=adj_a).json()
    assert claim_a["broker_id"] == "BRK-A"
    sub_b = client.post("/api/submissions", json=SUBMISSION, headers=uw_b).json()

    # Submissions: list and direct read
    assert sub_a["id"] not in {s["id"] for s in client.get("/api/submissions", headers=uw_b).json()}
    assert client.get(f"/api/submissions/{sub_a['id']}", headers=uw_b).status_code == 404
    assert client.get(f"/api/submissions/{sub_a['id']}", headers=uw_a).status_code == 200
    # Claims queue
    assert claim_a["id"] not in {c["id"] for c in client.get("/api/claims", headers=adj_b).json()}
    # Audit trail
    assert client.get(f"/api/audit/{sub_a['id']}", headers=uw_b).json() == []
    assert client.get(f"/api/audit/{claim_a['id']}", headers=uw_b).json() == []
    assert len(client.get(f"/api/audit/{sub_a['id']}", headers=uw_a).json()) == 1
    # Linking a claim to another broker's submission looks like it does not exist
    resp = client.post("/api/claims", json={**CLAIM, "submission_id": sub_a["id"]}, headers=adj_b)
    assert resp.status_code == 404
    # Portfolio: B's book contains only B's rows
    pb = client.get("/api/portfolio", headers=uw_b).json()
    b_subs = client.get("/api/submissions", headers=uw_b).json()
    assert pb["submissions"] == len(b_subs)
    assert all(s["broker_id"] == "BRK-B" for s in b_subs)
    assert sub_b["id"] in {s["id"] for s in b_subs}

    # Program-wide staff see both brokers
    seen = {s["id"] for s in client.get("/api/submissions", headers=staff).json()}
    assert {sub_a["id"], sub_b["id"]} <= seen


def test_scoping_does_not_change_the_rating(oidc):
    scoped = client.post("/api/submissions", json=SUBMISSION, headers=oidc(broker_id="BRK-A")).json()
    keyed = client.post("/api/submissions", json=SUBMISSION, headers={"x-api-key": "dev-underwriter-key"}).json()
    for field in ("decision", "premium", "tier", "risk_score", "composite", "factors", "rule_version"):
        assert scoped[field] == keyed[field]
