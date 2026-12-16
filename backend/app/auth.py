"""Authentication (OIDC bearer tokens, optional demo API keys) and role permissions.

OIDC: send ``Authorization: Bearer <jwt>``. The token must be signed by a key in
the provider's JWKS (RS256), and carry the configured issuer and audience, plus:
  - ``role``: underwriter, adjuster or auditor
  - ``broker_id``: the broker whose data the caller may see, or ``"*"`` for
    program-wide staff. A token without ``broker_id`` is refused (fail closed).

Configuration (read per request so tests and operators can change it):
  OIDC_ISSUER     expected ``iss``; bearer tokens are refused if unset
  OIDC_JWKS_URL   where to fetch signing keys (default: ``$OIDC_ISSUER/jwks``)
  OIDC_AUDIENCE   expected ``aud`` (default: ``programdesk-api``)

Demo API keys (``x-api-key``) work only when ``PD_ALLOW_API_KEYS=1``. Keys map to
roles through PD_API_KEYS ("key:role,key:role") and are always program-wide.
The defaults below are for local demos only.
"""

import os
from dataclasses import dataclass
from functools import lru_cache

import jwt
from fastapi import Header, HTTPException

PERMISSIONS = {
    "underwriter": {"submissions:read", "submissions:write", "referrals:resolve", "policies:bind", "claims:read",
                    "audit:read", "portfolio:read"},
    "adjuster": {"submissions:read", "claims:read", "claims:write", "audit:read", "portfolio:read"},
    "auditor": {"submissions:read", "claims:read", "audit:read", "portfolio:read"},
}

DEMO_KEYS = "dev-underwriter-key:underwriter,dev-adjuster-key:adjuster,dev-auditor-key:auditor"
ALL_BROKERS = "*"


@dataclass(frozen=True)
class Principal:
    subject: str
    role: str
    broker_id: str | None  # None means program-wide: sees every broker's data
    method: str  # "oidc" or "api_key"


def _key_roles() -> dict[str, str]:
    raw = os.getenv("PD_API_KEYS", DEMO_KEYS)
    pairs = (item.split(":", 1) for item in raw.split(",") if ":" in item)
    return {key.strip(): role.strip() for key, role in pairs}


def _api_keys_allowed() -> bool:
    return os.getenv("PD_ALLOW_API_KEYS", "0") == "1"


@lru_cache(maxsize=8)
def _jwks_client(url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(url, cache_keys=True)


def _principal_from_token(token: str) -> Principal:
    issuer = os.getenv("OIDC_ISSUER")
    if not issuer:
        raise HTTPException(401, "Bearer tokens are not enabled (OIDC_ISSUER is not set)")
    jwks_url = os.getenv("OIDC_JWKS_URL") or f"{issuer.rstrip('/')}/jwks"
    audience = os.getenv("OIDC_AUDIENCE", "programdesk-api")
    try:
        key = _jwks_client(jwks_url).get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["RS256"], audience=audience, issuer=issuer,
                            options={"require": ["exp", "iss", "aud", "sub"]})
    except (jwt.PyJWTError, jwt.PyJWKClientError) as exc:
        raise HTTPException(401, f"Invalid bearer token: {exc}") from None

    role = claims.get("role")
    if role not in PERMISSIONS:
        raise HTTPException(403, "Token has no recognised role claim")
    broker = claims.get("broker_id")
    if not isinstance(broker, str) or not broker:
        raise HTTPException(403, "Token has no broker_id claim")
    return Principal(subject=claims["sub"], role=role,
                     broker_id=None if broker == ALL_BROKERS else broker, method="oidc")


def _principal_from_key(key: str) -> Principal:
    role = _key_roles().get(key) if _api_keys_allowed() else None
    if role is None:
        raise HTTPException(401, "Missing or invalid credentials")
    return Principal(subject=f"api-key:{role}", role=role, broker_id=None, method="api_key")


def require(permission: str):
    def dependency(authorization: str | None = Header(default=None),
                   x_api_key: str | None = Header(default=None)) -> Principal:
        if authorization and authorization.lower().startswith("bearer "):
            principal = _principal_from_token(authorization[7:].strip())
        elif x_api_key:
            principal = _principal_from_key(x_api_key)
        else:
            raise HTTPException(401, "Missing or invalid credentials")
        if permission not in PERMISSIONS[principal.role]:
            raise HTTPException(403, f"The {principal.role} role cannot {permission}")
        return principal

    return dependency
