"""Pricing back-test: actual vs. expected loss ratio by tier, class and state.

REPORTS ONLY. Nothing here changes a rate, factor or rule file. Any rate change the
report suggests goes to the owner (see CLAUDE.md, "Escalate to the owner").

The test: if the rating factors are right, every segment should run at about the
same loss ratio as the whole book, because premium already reflects its risk. So
for each segment we report its loss ratio and its relativity to the book
(segment loss ratio / book loss ratio). A relativity well above 1 means the segment
may be underpriced; well below 1, overpriced. Segments with few claims are marked
low credibility instead of being flagged.

Pure function: no database access.
"""

from collections import defaultdict

DIMENSIONS = ("tier", "business_class", "state")


def _row(key: str, premium: float, losses: float, claims: int, policies: int, book_lr: float,
         tolerance: float, min_claims: int) -> dict:
    lr = losses / premium if premium else 0.0
    rel = lr / book_lr if book_lr else 0.0
    if claims < min_claims:
        signal = "low_credibility"
    elif rel > 1 + tolerance:
        signal = "above_book"
    elif rel < 1 - tolerance:
        signal = "below_book"
    else:
        signal = "in_line"
    return {"segment": key, "policies": policies, "premium": round(premium, 2),
            "incurred": round(losses, 2), "claims": claims, "loss_ratio": round(lr, 3),
            "relativity": round(rel, 2), "signal": signal}


def backtest(policies: list[dict], claims: list[dict], tolerance: float = 0.15,
             min_claims: int = 5) -> dict:
    """``policies``: quoted policies (id, premium, tier, business_class, state).
    ``claims``: {"policy_id", "amount"} rows. Returns the report as plain data."""
    by_policy = defaultdict(lambda: [0.0, 0])
    for c in claims:
        by_policy[c["policy_id"]][0] += c["amount"]
        by_policy[c["policy_id"]][1] += 1

    book_premium = sum(p["premium"] for p in policies)
    book_losses = sum(v[0] for v in by_policy.values())
    book_claims = sum(v[1] for v in by_policy.values())
    book_lr = book_losses / book_premium if book_premium else 0.0

    report = {
        "book": {"policies": len(policies), "premium": round(book_premium, 2),
                 "incurred": round(book_losses, 2), "claims": book_claims,
                 "loss_ratio": round(book_lr, 3)},
        "method": {"tolerance": tolerance, "min_claims": min_claims,
                   "relativity": "segment loss ratio / book loss ratio"},
    }
    for dim in DIMENSIONS:
        agg = defaultdict(lambda: [0.0, 0.0, 0, 0])  # premium, losses, claims, policies
        for p in policies:
            a = agg[p[dim]]
            losses, n = by_policy.get(p["id"], (0.0, 0))
            a[0] += p["premium"]
            a[1] += losses
            a[2] += n
            a[3] += 1
        report[f"by_{dim}"] = [_row(k, *agg[k], book_lr, tolerance, min_claims) for k in sorted(agg)]
    return report
