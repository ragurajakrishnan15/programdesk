"""Get a demo access token from the local mock OIDC provider (docker-compose service "oidc").

    python scripts/demo_token.py uw-brk-001        # underwriter, broker BRK-001
    python scripts/demo_token.py adj-brk-001       # adjuster, broker BRK-001
    python scripts/demo_token.py uw-brk-002        # underwriter, broker BRK-002
    python scripts/demo_token.py auditor-program   # auditor, all brokers

Paste the printed token into the sign-in box of the frontend, or send it as
"Authorization: Bearer <token>". Profiles are defined in docker/oidc-mock.json.
The mock provider is for local demos only. Uses only the standard library.
"""

import argparse
import json
import urllib.parse
import urllib.request

PROFILES = ["uw-brk-001", "adj-brk-001", "uw-brk-002", "auditor-program"]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("profile", choices=PROFILES)
    parser.add_argument("--issuer", default="http://localhost:8080/programdesk")
    args = parser.parse_args()
    form = urllib.parse.urlencode({
        "grant_type": "client_credentials",
        "client_id": "programdesk-demo",
        "client_secret": "not-a-secret",
        "scope": args.profile,
    }).encode()
    req = urllib.request.Request(f"{args.issuer}/token", data=form, method="POST",
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req) as resp:
        print(json.loads(resp.read())["access_token"])


if __name__ == "__main__":
    main()
