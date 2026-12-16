"""Seeded synthetic loss experience for the pricing back-test (decision D2).

SYNTHETIC DATA. There is no historical loss data in this project, so the back-test
runs on fake losses generated from the assumptions in ``synthetic_world.json``.
Every output is labelled synthetic. Pure functions: no database access, and the
same policies and seed always give the same losses.

How a policy's losses are drawn:
    expected loss = premium x base_loss_ratio x planted deviation(s) for its segment
    claim count   ~ Poisson(claim_frequency)
    each severity = (expected loss / claim_frequency) x lognormal noise with mean 1
"""

import hashlib
import json
import math
import random
from functools import lru_cache
from pathlib import Path

WORLD_PATH = Path(__file__).parent / "synthetic_world.json"


@lru_cache(maxsize=None)
def load_world() -> dict:
    return json.loads(WORLD_PATH.read_text())


def _rng(seed: int, policy_id: str) -> random.Random:
    # Python's hash() is salted per process, so derive the per-policy seed with sha256.
    digest = hashlib.sha256(f"{seed}:{policy_id}".encode()).digest()
    return random.Random(int.from_bytes(digest[:8], "big"))


def _poisson(rng: random.Random, lam: float) -> int:
    # Knuth's method; fine for the small frequencies used here.
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


def expected_loss(policy: dict, world: dict) -> float:
    mult = world["base_loss_ratio"]
    for dimension, table in world["planted_deviations"].items():
        mult *= table.get(policy[dimension], 1.0)
    return policy["premium"] * mult


def simulate_losses(policies: list[dict], seed: int = 7, world: dict | None = None) -> list[dict]:
    """One synthetic policy year of claims for each quoted policy.

    ``policies``: dicts with id, premium, business_class, state, tier.
    Returns a list of {"policy_id", "amount"} claims.
    """
    world = world or load_world()
    freq, sigma = world["claim_frequency"], world["severity_sigma"]
    claims = []
    for p in policies:
        rng = _rng(seed, p["id"])
        mean_severity = expected_loss(p, world) / freq
        for _ in range(_poisson(rng, freq)):
            noise = rng.lognormvariate(-sigma * sigma / 2, sigma)  # mean 1
            claims.append({"policy_id": p["id"], "amount": round(mean_severity * noise, 2)})
    return claims
