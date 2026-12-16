"""API-key auth with role-based permissions.

Keys map to roles through the PD_API_KEYS env var ("key:role,key:role").
The defaults below are for local demos only; set PD_API_KEYS in any real deployment.
"""

import os

from fastapi import Header, HTTPException

PERMISSIONS = {
    "underwriter": {"submissions:read", "submissions:write", "claims:read", "audit:read", "portfolio:read"},
    "adjuster": {"submissions:read", "claims:read", "claims:write", "audit:read", "portfolio:read"},
    "auditor": {"submissions:read", "claims:read", "audit:read", "portfolio:read"},
}

DEMO_KEYS = "dev-underwriter-key:underwriter,dev-adjuster-key:adjuster,dev-auditor-key:auditor"


def _key_roles() -> dict[str, str]:
    raw = os.getenv("PD_API_KEYS", DEMO_KEYS)
    pairs = (item.split(":", 1) for item in raw.split(",") if ":" in item)
    return {key.strip(): role.strip() for key, role in pairs}


def require(permission: str):
    def dependency(x_api_key: str | None = Header(default=None)) -> str:
        role = _key_roles().get(x_api_key or "")
        if role is None:
            raise HTTPException(401, "Missing or invalid API key")
        if permission not in PERMISSIONS[role]:
            raise HTTPException(403, f"The {role} role cannot {permission}")
        return role

    return dependency
