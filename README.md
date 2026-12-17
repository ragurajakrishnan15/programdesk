# ProgramDesk

[![CI](https://github.com/ragurajakrishnan15/programdesk/actions/workflows/ci.yml/badge.svg)](https://github.com/ragurajakrishnan15/programdesk/actions/workflows/ci.yml)

**Live demo: [programdesk.vercel.app](https://programdesk.vercel.app)**. Open the workstation and pick a demo identity: one click, no password. All data is fictional and may be reset. The demo runs for a limited time; everything also runs locally (see [Run it](#run-it)).

A small platform for running a specialty insurance program the way an MGA does. Brokers submit businesses (restaurants, fitness centers, power producers). The system rates them with explainable rules, quotes, refers or declines them, and puts referrals in an underwriter queue. It also triages claims and keeps an audit trail on every decision.

![ProgramDesk demo: rate a risk, bind it, try a what-if in the pricing lab, resolve a referral, see the data](docs/demo.gif)

**At a glance**

- **Stack:** React (Vite), Python / FastAPI, SQLAlchemy, PostgreSQL 16 with Alembic migrations, Docker Compose, GitHub Actions.
- **Explainable by design:** every premium traces to named factors with a reason string. Rates and thresholds live in a versioned JSON rule file, so any past decision can be re-run exactly.
- **Real access control:** OIDC sign-in, roles (underwriter, adjuster, auditor), and per-broker data scoping, all enforced on the server.
- **Tested:** backend tests run on SQLite locally and Postgres 16 in CI, including a check that the migrations match the models. The frontend has Vitest component tests.
- **Pricing lab:** a "What if" mode on any rated worksheet re-rates live under the stored rule version, draws a premium bridge from base to final and ranks what moves the price most. Nothing is saved.
- **Command palette (Ctrl/Cmd K):** one search box for views, actions, submissions and policies, built to the WAI-ARIA combobox pattern.
- **Keyboard triage:** j/k, Enter and Escape in the lists, `a`/`d` in referrals, `?` for the shortcut sheet. Light motion only, off with reduced motion.
- **Deployed:** the site is on Vercel. Vercel forwards `/api` to AWS, where the API runs on ECS Fargate behind CloudFront and an ALB, with RDS Postgres 16. All of it is Terraform. Deploys run from a GitHub Actions workflow that uses OIDC, so no AWS keys are stored, and each deploy needs approval.

## Architecture

```mermaid
flowchart LR
    B["Browser<br/>React + Vite"] -->|"REST + bearer JWT"| A["FastAPI API"]
    O["OIDC provider"] -->|"issues JWTs"| B
    A -->|"verifies signature via JWKS"| O
    A -->|"SQLAlchemy"| P[("PostgreSQL 16")]
    M["Alembic migrations"] -->|"apply the schema"| P
    R["rules/&lt;version&gt;.json"] -->|"read by"| E["Pure rating and triage engines"]
    A --> E
```

The five domain tables (all of them carry `broker_id`, which is how per-broker scoping works):

```mermaid
erDiagram
    submissions ||--o| referral_resolutions : "resolved by"
    submissions ||--o| policies : "bound into"
    submissions ||--o{ claims : "optional link"
    submissions ||--o{ audit_events : "entity_id"
    claims ||--o{ audit_events : "entity_id"
    submissions {
        string id PK
        string broker_id
        string business_name
        string state
        string business_class
        json payload
        string decision
        float premium
        string tier
        int risk_score
        json result
        string rule_version
    }
    referral_resolutions {
        string id PK
        string submission_id UK
        string broker_id
        string decision
        float premium
        string reason
        string decided_by
        string rule_version
    }
    policies {
        string id PK
        string policy_number UK
        string submission_id UK
        string broker_id
        float premium
        string premium_source
        date effective_date
        date expiration_date
        string bound_by
        string rule_version
    }
    claims {
        string id PK
        string submission_id
        string broker_id
        string loss_type
        float reported_amount
        string priority
        string route
        json payload
        json result
        string rule_version
    }
    audit_events {
        int id PK
        string entity_type
        string entity_id
        string broker_id
        string action
        string rule_version
        json input
        json output
    }
```

`submission_id` links are plain columns, not database foreign keys.

### See the data yourself

With `docker compose up` running:

```
docker compose exec db psql -U programdesk -d programdesk -c "\dt"
docker compose exec db psql -U programdesk -d programdesk -c "select business_name, decision, premium, rule_version from submissions order by created_at desc limit 5;"
```

The app shows the same thing in its **System** view (`#/system`): database engine and version, migration revision against head, live row counts per table, and the latest audit events, all limited to what the signed-in caller may see.

## What it does

**Underwriting.** A broker-style submission (restaurant, fitness center, or power generation risk) is checked against appetite and footprint rules. Eligible risks are rated from a base exposure rate, then adjusted by named multiplicative factors: limit, state territory, loss history, business tenure, fire suppression, and monitored alarm. Every factor carries a reason string. The result is a quote, a referral to an underwriter, or a decline.

**Referral queue.** A referred risk lands in a work queue (`GET /api/referrals`). An underwriter approves it with their own premium or declines it, always with a written reason (`POST /api/submissions/{id}/resolution`, underwriter role only). The decision is stored in its own table with the rule version and who decided, and written to the audit trail. The original rating is never edited, and where the engine had indicated a premium the API returns it next to the underwriter's.

**Binding and policies.** An underwriter binds a quote, or a referral they approved, into a one-year policy (`POST /api/submissions/{id}/bind`, underwriter role only). The policy stores the premium and its source (`rated` or `underwriter`), the tier, the effective and expiration dates, who bound it and the rule version, and gets a number like `PD-2026-4F2A1C`. Start dates may be up to 30 days back or 90 days ahead. Binding writes an audit event on both the policy and the submission, and each submission now reports its policy and whether it is bindable. `GET /api/policies` searches by business name or policy number, and a policy's status (`pending`, `in_force`, `expired`) is derived from today's date.

**Desk.** `GET /api/desk` is the underwriter's one-screen summary: open referrals, quotes waiting to be bound, policies and premium in force, open P1 claims, and the last 12 audit events as plain sentences. It is broker-scoped like everything else. `GET /api/rules/detail` returns the full rule sheet for any version, and `GET /api/submissions` accepts search filters with the filtered total in an `X-Total-Count` header.

**Claims triage.** A reported claim gets a priority (P1 to P3) and a route (complex claims, SIU review, coverage review, or standard adjuster). Flags come from late reporting, amount over the policy limit (when linked to a quoted submission), and review language in the description. The triage is deterministic and returns the reasons for each decision.

**Sign-in, roles and broker scoping.** Callers sign in with OIDC. The API validates the bearer token's signature against the provider's keys, along with issuer, audience and expiry. It reads two claims: `role` (underwriter, adjuster or auditor) and `broker_id`. Underwriters rate risks, adjusters triage claims, and auditors have read-only access. A caller with a broker id sees only that broker's submissions, claims, audit trail and portfolio. Records from another broker answer 404. `broker_id: "*"` marks program-wide staff, and a token without `broker_id` is refused. All of this is enforced on the server, not just hidden in the UI. For the demo, docker-compose runs a local mock OIDC provider. The original demo API keys still work when `PD_ALLOW_API_KEYS=1`; they are program-wide, so they see every broker; use a token from `scripts/demo_token.py` (or set `PD_ALLOW_API_KEYS=0` in compose) to show per-broker scoping. They are off by default.

**Batch and portfolio.** `POST /api/submissions/batch` rates up to 500 risks in one transaction, like a broker's monthly bordereau. `GET /api/portfolio` returns written premium, quote rate, tier mix, and claims by route for the book of business.

**Pricing back-test (synthetic).** `GET /api/backtest` checks the quoted book against seeded synthetic losses and reports loss ratio by tier, class and state. Each segment's loss ratio is shown relative to the whole book; if the rating factors are right, every segment sits near 1.00. There is no real loss history in this project, so the losses come from `backend/app/synthetic_world.json`, which plants a few deviations on purpose, and every output is labelled synthetic. The back-test only reports. It never changes a rate. It appears on the Portfolio view and in `python scripts/backtest.py`.

**Audit trail.** Each rating and triage writes an append-only event: the input, the output, and the rule version that produced it. `GET /api/audit/{id}` returns the full history of one decision.

**Rules as data.** Thresholds, rates, and factors live in `backend/app/rules/<version>.json` (currently `2026.12.1.json`). Compliance or actuarial teams can review the file without reading code. `rules/CURRENT` names the version new decisions use. Old rule files are kept unchanged, and each decision stores its rule version, so any past quote or triage can be re-run under the exact rules that produced it.

To ship new rules: copy the current file to `rules/<new-version>.json`, set its `"version"` field to match, make the change, and point `rules/CURRENT` at it. Never edit a rule file once a decision has used it.

## Run it

A 5-minute walkthrough is in `docs/DEMO.md`.

Backend and Postgres via Docker (the API container runs `alembic upgrade head` before it starts serving):

    docker compose up --build

Seed about 200 synthetic risks and 60 claims so the portfolio has data:

    python scripts/seed_demo.py --base http://localhost:8000

Frontend (in a second terminal):

    cd frontend && npm install && npm run dev

Open http://localhost:5173 and paste a demo key into the sign-in box: `dev-underwriter-key`, `dev-adjuster-key`, or `dev-auditor-key`. API docs are at http://localhost:8000/docs.

To sign in as a broker-scoped user instead, get a token from the mock OIDC provider and paste it into the same box:

    python scripts/demo_token.py uw-brk-001       # underwriter at broker BRK-001
    python scripts/demo_token.py adj-brk-001      # adjuster at broker BRK-001
    python scripts/demo_token.py uw-brk-002       # underwriter at broker BRK-002
    python scripts/demo_token.py auditor-program  # auditor, all brokers

The seed script spreads its risks across BRK-001, BRK-002 and BRK-003. Signed in as `uw-brk-001`, you see only BRK-001's book. Profiles live in `docker/oidc-mock.json`. Outside Docker, the API accepts tokens when `OIDC_ISSUER` (and optionally `OIDC_JWKS_URL` and `OIDC_AUDIENCE`) are set, and demo keys when `PD_ALLOW_API_KEYS=1`.

Local without Docker (SQLite by default):

    cd backend
    python -m venv .venv && source .venv/bin/activate
    pip install -r requirements.txt
    alembic upgrade head          # create or update the schema (programdesk.db)
    PD_ALLOW_API_KEYS=1 uvicorn app.main:app --reload

The API does not create tables itself; Alembic owns the schema. Run `alembic upgrade head` again whenever you pull a new migration. Both commands read `DATABASE_URL`, so the same steps work against Postgres.

If you have a database created by an older version of ProgramDesk (before migrations), its tables already match the first migration. Mark it as migrated once with `alembic stamp 0001`, then use `alembic upgrade head` as usual.

## Schema changes

    cd backend
    # edit app/models.py, then:
    alembic revision --autogenerate -m "describe the change"
    # review the generated file in alembic/versions/, then:
    alembic upgrade head

`tests/test_migrations.py` fails if the models and the migrations drift apart, and CI runs `alembic check` against Postgres 16.

## Deploy (AWS)

The live demo runs on two hosts:
- **Website:** Vercel, which forwards `/api/*` to AWS, so the browser sees one origin.
- **API on AWS** (`infra/terraform/`): ECS Fargate behind an ALB, which only accepts CloudFront's secret origin header. CloudFront in front of it supplies HTTPS. The database is RDS Postgres 16, with its password held in Secrets Manager.

There is also a $40 budget alarm.

`.github/workflows/deploy.yml` deploys by hand only, after approval. It signs in through GitHub OIDC, pushes the image, rolls the service and runs a smoke test, and it can seed or reset the demo data. CI runs `terraform fmt` and `terraform validate` with no credentials.

`infra/README.md` covers go-live, operations and teardown.

## Tests

    cd backend && pytest

Backend: 83 tests, passing on both Postgres 16 and SQLite. The test database is built by running the Alembic migrations, the same way production builds it. They cover rating (baseline math, stacking credits, minimum premium, referral, decline, determinism), claims triage (priority, routing, SIU and coverage flags), API behavior (validation, audit writes, cross-record lookups), role enforcement and OIDC sign-in (every 401 and 403 path: expired, wrong issuer or audience, bad signature, unsigned, no broker claim, unknown role, keys off by default), per-broker isolation (broker A can never read broker B's submissions, claims, audit or portfolio), batch rating, the portfolio summary, the pricing back-test (loss ratio and relativity math worked by hand, deterministic synthetic losses, a planted deviation is recovered, the report changes nothing), deployment config (database URL from RDS parts with a safely escaped password), rule versioning (stored decisions re-run under their stored version give the same result, even after a newer version ships), migrations (the database is at head, the models match the migrations, and downgrade then upgrade round-trips), and the referral queue (only open referrals are queued, approve and decline write an audit event with the original rule version, the original rating is never changed, 409 on a second decision or a non-referral, 422 validation, 403 for adjusters and auditors, cross-broker 404).

Frontend: `cd frontend && npm test` runs Vitest component tests for sign-in headers, the rating-factor card, and the back-test panel's signals and error state.

CI applies the migrations to a Postgres 16 service container, runs `alembic check`, and runs the backend tests there. It also runs the frontend tests, builds the frontend, and builds the production API image, and runs `terraform fmt`/`validate` (`.github/workflows/ci.yml`).

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/system` | Database engine and version, migration revision vs head, row counts per table, latest audit events; broker-scoped |
| GET | `/api/health` | Liveness and current rule version |
| GET | `/api/rules` | Classes, limits, and footprint for the UI |
| POST | `/api/submissions` | Rate a risk, store it, write audit event |
| GET | `/api/submissions?q=&decision=&business_class=&state=&limit=&offset=` | Search submissions, newest first; `X-Total-Count` header holds the filtered total |
| GET | `/api/rules/detail?version=` | Full rule sheet for a version, plus the list of versions and the current one |
| POST | `/api/rate/preview` | What-if rating: same body as a submission plus optional `rule_version`. Same engine, writes nothing (no row, no audit event). Any role |
| POST | `/api/submissions/{id}/bind` | Underwriter binds a quote or approved referral into a policy; audit events on policy and submission |
| GET | `/api/policies?q=&status=` | Policies, newest first, broker-scoped; `status` is pending, in_force or expired |
| GET | `/api/policies/{id}` | One policy with its full submission |
| GET | `/api/desk` | Desk summary: open work, policies in force, recent events |
| GET | `/api/submissions/{id}` | One submission with factors and reasons |
| POST | `/api/claims` | Triage a claim, optionally against a quoted submission's limit |
| GET | `/api/claims` | Claims queue, sorted by priority |
| POST | `/api/submissions/batch` | Rate up to 500 risks in one transaction |
| GET | `/api/referrals?status=open\|resolved` | Underwriter referral queue, oldest first, broker-scoped |
| POST | `/api/submissions/{id}/resolution` | Underwriter approves (with premium) or declines a referral; audit event written |
| GET | `/api/audit/{entity_id}` | Audit trail for a submission or claim |
| GET | `/api/portfolio` | Book-of-business summary |
| GET | `/api/backtest?seed=7` | Pricing back-test on synthetic losses (report only) |

Every route except health and rules requires `Authorization: Bearer <token>`, or `x-api-key` when demo keys are enabled. Results are limited to the caller's broker.

## Screenshots

Portfolio view with the pricing back-test (seeded data, synthetic losses):

![Portfolio](docs/portfolio.png)

Submissions with the rating factors and audit trail for a quoted risk:

![Submissions](docs/submissions.png)

Pricing lab: the limit raised from $1M to $5M on a quoted risk, re-rated under its stored rule version without saving anything:

![Pricing lab](docs/pricing-lab.png)

## Layout

    backend/
      app/
        rating.py        pure rating engine, returns factors and reasons
        claims.py        pure triage engine
        backtest.py      pure back-test report (loss ratio and relativity by segment)
        synthetic_losses.py + synthetic_world.json   seeded SYNTHETIC loss generator
        rules/           one JSON file per rule version, plus CURRENT
        main.py          FastAPI routes and audit writes
        models.py        SQLAlchemy models (JSON columns work on Postgres and SQLite)
      alembic/           schema migrations (versions/0001_initial_schema.py, ...)
      alembic.ini
      tests/
    frontend/
      src/components/    Underwriting, Submissions, AuditTrail, Claims, Portfolio
    scripts/seed_demo.py     demo data (uses the demo keys)
    scripts/backtest.py      print the back-test for a running API
    scripts/demo_token.py    demo tokens from the mock OIDC provider
    docker/oidc-mock.json    mock OIDC provider: demo users, roles and brokers
    .github/workflows/ci.yml
    docker-compose.yml   Postgres 16 + mock OIDC provider + API
    backend/Dockerfile.prod   production API image (non-root, no tests)
    infra/terraform/     AWS: ECS Fargate, RDS Postgres 16, CloudFront, deploy role, budget (owner applies)

## Design choices

- **Pure engines, thin API.** Rating and triage are plain functions with no database access, so they're fast to test and easy to reuse in batch jobs.
- **Explainability first.** Every number traces back to a named factor. This is the property underwriters and auditors ask for first, and it's why the engine is rule-based rather than a black-box model.
- **Versioned decisions.** The rule version is stored with every output, so a quote from six months ago can be reproduced exactly.
- **Postgres in production, SQLite for tests.** The same SQLAlchemy models and the same Alembic migrations run on both.

## Next steps

- Owner: apply `infra/terraform` and push the first image (see `infra/README.md`)
