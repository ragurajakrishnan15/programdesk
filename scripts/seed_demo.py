"""Seed a running ProgramDesk API with synthetic submissions and claims.

    python scripts/seed_demo.py --base http://localhost:8000

Uses the demo API keys, so the API must run with PD_ALLOW_API_KEYS=1 (docker-compose
sets it). Risks are spread across three synthetic brokers; claims inherit the broker of
their submission. Uses only the standard library. Random seed is fixed so the demo data is reproducible.
"""

import argparse
import json
import random
import urllib.request
from datetime import date, timedelta

CLASSES = {
    "restaurant": (300_000, 4_000_000),      # annual revenue
    "fitness_center": (200, 3_000),          # members
    "power_generation": (5, 120),            # MW
}
BROKERS = ["BRK-001", "BRK-002", "BRK-003"]  # synthetic brokers for per-broker scoping demos
STATES = ["NY", "NJ", "TX", "IL", "CA", "OH", "WY"]  # WY is outside footprint on purpose
CLAIM_TEXT = [
    "Kitchen fire damaged the cooking line and dining room.",
    "Burst pipe flooded the storage room and damaged inventory.",
    "Walk-in cooler failed overnight; spoiled product written off.",
    "Member slipped on wet floor near the pool entrance.",
    "Total loss of inventory after reported theft, no witnesses to the event.",
    "Generator control board failed during a grid event.",
]


def post(base: str, path: str, body: dict, key: str) -> dict:
    req = urllib.request.Request(
        base + path, data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-api-key": key}, method="POST",
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:8000")
    parser.add_argument("--submissions", type=int, default=200)
    parser.add_argument("--claims", type=int, default=60)
    args = parser.parse_args()
    rng = random.Random(42)

    items = []
    for i in range(args.submissions):
        cls = rng.choice(list(CLASSES))
        lo, hi = CLASSES[cls]
        items.append({
            "business_name": f"Demo Risk {rng.randint(1000, 9999)}",
            "state": rng.choice(STATES),
            "business_class": cls,
            "exposure": float(rng.randint(lo, hi)),
            "limit": rng.choice([1_000_000, 1_000_000, 2_000_000, 5_000_000]),
            "loss_count_5y": min(4, int(rng.expovariate(1.2))),
            "years_in_business": rng.randint(0, 25),
            "fire_suppression": rng.random() < 0.6,
            "alarm_monitored": rng.random() < 0.5,
            # Assigned round-robin, not from rng, so the risks match earlier seeds exactly.
            "broker_id": BROKERS[i % len(BROKERS)],
        })
    batch = post(args.base, "/api/submissions/batch", {"items": items}, "dev-underwriter-key")
    print("batch:", {k: v for k, v in batch.items() if k != "ids"})

    today = date(2026, 12, 16)
    for sub_id in batch["ids"][: args.claims]:
        loss = today - timedelta(days=rng.randint(1, 90))
        report = loss + timedelta(days=rng.choice([0, 1, 2, 5, 14, 45]))
        post(args.base, "/api/claims", {
            "submission_id": sub_id,
            "loss_type": rng.choice(["property_fire", "business_interruption",
                                     "liability_slip_fall", "equipment_breakdown"]),
            "date_of_loss": loss.isoformat(),
            "reported_date": report.isoformat(),
            "reported_amount": float(rng.choice([800, 4_500, 18_000, 40_000, 120_000, 260_000])),
            "description": rng.choice(CLAIM_TEXT),
        }, "dev-adjuster-key")
    print("claims seeded:", args.claims)


if __name__ == "__main__":
    main()
