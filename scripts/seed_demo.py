"""Seed a running ProgramDesk API with synthetic submissions and claims.

    python scripts/seed_demo.py --base http://localhost:8000

Uses the demo API keys, so the API must run with PD_ALLOW_API_KEYS=1 (docker-compose
sets it). Risks are spread across three synthetic brokers; claims inherit the broker of
their submission. Uses only the standard library. Random seed is fixed so the demo data is reproducible.
"""

import argparse
import json
import math
import random
import urllib.request
from datetime import date, datetime, timedelta, timezone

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


# Fictional names: word lists by class, combined deterministically. Not rating inputs.
NAME_WORDS = {
    "restaurant": (
        ["Harbor Street", "Calle Ocho", "Lindenwood", "Third Ward", "Maple Court", "Copper Kettle", "Juniper",
         "Old Mill", "Saltmarsh", "Bellwether", "Fernhill", "Cedar Point", "Marigold", "Ironbridge", "Quarry Lane"],
        ["Diner", "Taqueria", "Bistro", "Noodle Bar", "Grill", "Kitchen", "Trattoria", "Smokehouse", "Cafe", "Tavern"],
    ),
    "fitness_center": (
        ["Iron Peak", "Riverside", "Northgate", "Summit Ridge", "Granite", "Lakeshore", "Foxhall", "Redwood",
         "Pinecrest", "Bluebird", "Stonegate", "Harborview", "Westbrook", "Clearwater", "Highland"],
        ["Fitness", "Athletic Club", "Yoga Studio", "Strength Lab", "CrossFit", "Health Club", "Boxing Gym", "Pilates"],
    ),
    "power_generation": (
        ["Mesa Ridge", "Blue Hollow", "Kettle Falls", "Cinder Flat", "Prairie Rose", "Tamarack", "Eagle Bluff",
         "Silver Basin", "Larkspur", "Red Cedar", "Stillwater", "Coyote Run", "Aspen Gap", "Windmill Creek", "Granite Fork"],
        ["Solar LLC", "Wind Partners", "Hydro", "Energy Center", "Power Co-op", "Biomass LP", "Storage & Solar", "Generating Station"],
    ),
}


def business_name(cls: str, n: int, i: int, used: set) -> str:
    """Name from the class word lists. `n` is the draw the old name used, so the RNG stream is unchanged."""
    places, kinds = NAME_WORDS[cls]
    k = 0
    while True:
        name = f"{places[(n + k) % len(places)]} {kinds[((n // len(places)) + i + k) % len(kinds)]}"
        if name not in used:
            used.add(name)
            return name
        k += 1


def post(base: str, path: str, body: dict, key: str) -> dict:
    req = urllib.request.Request(
        base + path, data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-api-key": key}, method="POST",
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())


def get(base: str, path: str, key: str):
    req = urllib.request.Request(base + path, headers={"x-api-key": key})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())


APPROVE_REASONS = [
    "Sprinklered building with a clean five-year record; accepted at a modest load.",
    "Broker supplied a loss-control survey and corrected the open recommendations.",
    "Long-tenured operator with monitored alarm; priced at underwriter discretion.",
    "Prior losses were one-off and repaired; accepted with a higher premium.",
]
DECLINE_REASONS = [
    "Loss frequency is above what the program can price; declined.",
    "Open fire-safety recommendations were not addressed by the broker.",
    "Exposure and loss history together fall outside program appetite.",
]
EXPOSURE_RATE = {"restaurant": 0.0045, "fitness_center": 38.0, "power_generation": 1850.0}


def plan_referrals(base: str, key: str, approve: int = 7, decline: int = 3) -> list[tuple[str, dict]]:
    """Decisions for the oldest open referrals: (submission id, resolution body). Nothing is posted here."""
    plan = []
    for i, ref in enumerate(get(base, "/api/referrals?status=open", key)[: approve + decline]):
        if i < approve:
            if ref.get("base_premium") is not None and ref.get("composite") is not None:
                premium = math.ceil(ref["base_premium"] * ref["composite"] / 100) * 100
            else:  # referred on losses before pricing: a loaded rate on the exposure
                premium = max(2500, math.ceil(ref["exposure"] * EXPOSURE_RATE[ref["business_class"]] * 1.8 / 100) * 100)
            body = {"decision": "quote", "premium": float(premium), "reason": APPROVE_REASONS[i % len(APPROVE_REASONS)]}
        else:
            body = {"decision": "decline", "reason": DECLINE_REASONS[i % len(DECLINE_REASONS)]}
        plan.append((ref["id"], body))
    return plan


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:8000")
    parser.add_argument("--submissions", type=int, default=200)
    parser.add_argument("--claims", type=int, default=60)
    args = parser.parse_args()
    rng = random.Random(42)

    items = []
    used: set = set()
    for i in range(args.submissions):
        cls = rng.choice(list(CLASSES))
        lo, hi = CLASSES[cls]
        items.append({
            "business_name": business_name(cls, rng.randint(1000, 9999), i, used),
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

    # Claim payloads come from the RNG in the same order as before. The last few are held back
    # so they land among the final actions and show up in the Desk feed.
    today = date(2026, 12, 16)
    claims = []
    for sub_id in batch["ids"][: args.claims]:
        loss = today - timedelta(days=rng.randint(1, 90))
        report = loss + timedelta(days=rng.choice([0, 1, 2, 5, 14, 45]))
        claims.append({
            "submission_id": sub_id,
            "loss_type": rng.choice(["property_fire", "business_interruption",
                                     "liability_slip_fall", "equipment_breakdown"]),
            "date_of_loss": loss.isoformat(),
            "reported_date": report.isoformat(),
            "reported_amount": float(rng.choice([800, 4_500, 18_000, 40_000, 120_000, 260_000])),
            "description": rng.choice(CLAIM_TEXT),
        })
    held = min(4, len(claims))
    for c in claims[: len(claims) - held]:
        post(args.base, "/api/claims", c, "dev-adjuster-key")
    print("claims seeded:", args.claims)

    # Bind about 75% of the quotes. Which ones, and their start dates (0-30 days back), come from
    # the seeded RNG; dates are relative to today because the API rejects dates outside its window.
    uw = "dev-underwriter-key"
    quoted = {s["id"] for s in get(args.base, "/api/submissions?decision=quote&limit=500", uw)}
    now = datetime.now(timezone.utc).date()
    bound = 0
    for sub_id in batch["ids"]:
        if sub_id in quoted and rng.random() < 0.75:
            effective = now - timedelta(days=rng.randint(0, 30))
            post(args.base, f"/api/submissions/{sub_id}/bind", {"effective_date": effective.isoformat()}, uw)
            bound += 1

    # Last activity, interleaved so the Desk feed is a mix: ten referral decisions (seven approved,
    # then bound), and the held claims. Each approval is bound two steps after it is decided.
    decisions = plan_referrals(args.base, uw)
    steps, pending = [], []
    held_claims = claims[len(claims) - held:]
    for i, (sub_id, body) in enumerate(decisions):
        steps.append(("resolve", sub_id, body))
        if body["decision"] == "quote":
            pending.append(sub_id)
        if i % 3 == 2 and held_claims:
            steps.append(("claim", held_claims.pop(0), None))
        if len(pending) > 1 or (pending and i % 2 == 1):
            steps.append(("bind", pending.pop(0), None))
    steps += [("bind", sub_id, None) for sub_id in pending]
    steps += [("claim", c, None) for c in held_claims]
    for kind, item, body in steps:
        if kind == "resolve":
            post(args.base, f"/api/submissions/{item}/resolution", body, uw)
        elif kind == "bind":
            effective = now - timedelta(days=rng.randint(0, 30))
            post(args.base, f"/api/submissions/{item}/bind", {"effective_date": effective.isoformat()}, uw)
            bound += 1
        else:
            post(args.base, "/api/claims", item, "dev-adjuster-key")
    print("policies bound:", bound)


if __name__ == "__main__":
    main()
