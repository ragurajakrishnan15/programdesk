"""Print the pricing back-test for a running ProgramDesk API.

    python scripts/backtest.py --base http://localhost:8000 [--seed 7]

SYNTHETIC: losses are generated from backend/app/synthetic_world.json, not real
experience. The report never changes a rate; any rate change goes to the owner.
Uses the demo auditor key (API must run with PD_ALLOW_API_KEYS=1), or pass --token.
Uses only the standard library.
"""

import argparse
import json
import urllib.request


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:8000")
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--token", help="OIDC access token (default: demo auditor key)")
    args = parser.parse_args()
    headers = ({"Authorization": f"Bearer {args.token}"} if args.token
               else {"x-api-key": "dev-auditor-key"})
    req = urllib.request.Request(f"{args.base}/api/backtest?seed={args.seed}", headers=headers)
    with urllib.request.urlopen(req) as resp:
        r = json.loads(resp.read())

    b = r["book"]
    print(f"{r['label']}  (world {r['world_version']}, seed {r['seed']}, rules {', '.join(r['rule_versions'])})")
    print(f"Book: {b['policies']} policies, premium ${b['premium']:,.0f}, incurred ${b['incurred']:,.0f}, "
          f"{b['claims']} claims, loss ratio {b['loss_ratio']:.3f}\n")
    for dim, title in (("tier", "Tier"), ("business_class", "Class"), ("state", "State")):
        print(f"{title:<18}{'policies':>9}{'claims':>8}{'loss ratio':>12}{'relativity':>12}  signal")
        for row in r[f"by_{dim}"]:
            print(f"{row['segment']:<18}{row['policies']:>9}{row['claims']:>8}{row['loss_ratio']:>12.3f}"
                  f"{row['relativity']:>12.2f}  {row['signal']}")
        print()
    print("Report only. Relativity = segment loss ratio / book loss ratio; "
          f"flagged outside +/-{r['method']['tolerance']:.0%} with at least {r['method']['min_claims']} claims.")


if __name__ == "__main__":
    main()
