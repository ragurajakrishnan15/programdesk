# ProgramDesk: 5-minute demo script

What to show, in order, and what to say. Every step works on a fresh `docker compose up`.

## Before you start (2 minutes, off camera)

    docker compose up --build                            # Postgres 16, mock OIDC, API (migrates on start)
    python scripts/seed_demo.py --base http://localhost:8000
    cd frontend && npm install && npm run dev            # http://localhost:5173

Paste `dev-underwriter-key` into the sign-in box. Get one broker token ready:

    python scripts/demo_token.py uw-brk-001

## 1. Explainable underwriting (1 minute)

**Underwriting** tab. Rate a restaurant in NY with a $1M limit, 6 years in business, fire suppression and a monitored alarm.

- Point at the quote card: base premium, then each named factor (limit, territory, loss history, tenure, fire suppression, alarm) with its multiplier and reason.
- "Every premium number traces to a named factor with a reason string. No black-box model."
- Change the state to WY, which is outside the footprint, and show the decline with its reason. Set 3+ losses and show the referral.

## Pricing lab (45 seconds)

Open a rated submission and choose **What if**. Raise the limit from $1M to $2M and watch the changed factor show its old multiplier struck through with a dollar delta, and the bridge redraw. Raise losses to 3 and the chip flips to Refer with the reason. Point at "What moves this price most", click a row to apply it, then show "Exploring. Nothing is saved." Try Ctrl+K and j/k in the lists on the way.

## 2. Rules as data, versioned (45 seconds)

Open `backend/app/rules/2026.12.1.json`.

- "Rates, factors, tiers and thresholds live here, not in Python. Compliance can review this file without reading any code."
- "Each decision stores this version. Old rule files are never edited, so any past quote can be re-run under the exact rules that produced it." (`tests/test_rule_versions.py` proves it.)

## 3. Audit trail (30 seconds)

**Submissions** tab. Click the declined WY risk.

- The audit trail shows the input, the output and the rule version for that decision. It is append-only.

### Show where the data lives (30 seconds)

Open the **System** view, then show the same rows in the database:

```
docker compose exec db psql -U programdesk -d programdesk -c "\dt"
docker compose exec db psql -U programdesk -d programdesk -c "select business_name, decision, premium, rule_version from submissions order by created_at desc limit 5;"
```

- "The UI, the API and Postgres agree: these are the rows behind the screen, each stamped with its rule version."

## 4. Claims triage (45 seconds)

**Claims triage** tab. Sign in as `dev-adjuster-key`.

- Report a $260,000 fire against a quoted $1M policy, then a "total loss after theft, no witnesses" claim reported 45 days late.
- Show the priority, route (complex claims, SIU review) and the flags with reasons. "Deterministic, explainable, and stamped with the rule version."

## 5. Roles and broker scoping (1 minute)

- As `dev-auditor-key`, try to rate a risk: the server answers 403. "Roles are enforced on the server; hiding a button is not enforcement."
- Paste the `uw-brk-001` token. The sign-in box shows "underwriter · BRK-001". The Submissions and Portfolio views now show only BRK-001's book.
- "A broker can never read another broker's submissions, claims, audit trail or portfolio. Those records answer 404, so they don't even reveal they exist."
- Note: the demo API keys are program-wide and see every broker. To show per-broker scoping, sign in with an OIDC token from `scripts/demo_token.py`, or set `PD_ALLOW_API_KEYS=0` in compose.

## 6. Portfolio and pricing back-test (1 minute)

**Portfolio** tab, signed in as `dev-auditor-key` again.

- Written premium, quote rate, tier mix, claims by route.
- Scroll to **Pricing back-test**. "No real loss history ships with this demo, so these losses are synthetic, seeded and labelled as such."
- "If pricing is right, every segment's loss ratio sits near the book's, at a relativity of 1.00. NY shows above book because the synthetic world planted that on purpose, and the back-test found it."
- Be honest about noise. The seeded demo book has about 40 synthetic claims, so some segments swing a lot with nothing planted (restaurants showed 2.37 in a test run). "This is why the report shows claim counts and marks thin segments as low credibility. A real back-test needs years of experience."
- "The report never changes a rate. A suggested rate change goes to a human."

## Close (15 seconds)

- Migrations through Alembic, CI on Postgres 16, Terraform for ECS Fargate + RDS + CloudFront validated in CI. Applying it is a deliberate human step.
