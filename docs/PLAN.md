# ProgramDesk: plan to finish

Written 2026-12-16 by the project lead. The project lead updates this file as work lands; `CLAUDE.md` stays the brief.

## Where things stand (checked 2026-12-16)

- Backend: 25/25 pytest tests pass on SQLite (Python 3.11).
- Frontend: `npm ci && npm run build` succeeds (Vite, 158 kB JS).
- The folder was **not a git repository**, so there was nowhere to commit. Phase 0 fixes that.
- The schema is created by `Base.metadata.create_all` at import time in `main.py` (roadmap item 1).
- Auth is static API keys mapped to three roles in `auth.py` (roadmap item 2).
- Only one rule file exists (`rating_v1.json`, version `2026.12.1`). The code always loads the current file. A decision stores its rule version, but once the file changes, older decisions can no longer be re-run. See decision D4. (Fixed 2026-12-16: rule files are now `rules/<version>.json` with a `rules/CURRENT` pointer.)

## Phases

Each phase ends with tests passing, the frontend building, a commit on its own branch, and a line in the CLAUDE.md decisions log.

### Phase 0: housekeeping (lead decides, no owner input) — DONE 2026-12-16
- `git init`, `.gitignore` (node_modules, dist, .pytest_cache, *.db, .venv), baseline commit on `main`.
- Work branches from here on: `feat/<item>`.

### Phase 1: Alembic migrations (roadmap 1, lead decides) — DONE 2026-12-16
- Add pinned `alembic` to `requirements.txt`. Create `backend/alembic/` with an initial migration that matches the current models exactly.
- Replace `create_all` at import time with `alembic upgrade head` (on startup in Docker, and a `conftest.py` fixture for tests).
- Tests: the migration runs on SQLite; CI runs it on Postgres 16; a check that the models and the migration head match (autogenerate gives no diff).
- Docs: README "Run it" and "Layout" sections.
- Done: migration `0001`, Docker startup migrates, tests build the schema via Alembic (28 tests), CI runs `alembic upgrade head` + `alembic check` on Postgres 16. Leftover: not run against a local Postgres (Docker daemon was off); CI covers it once a remote exists.

### Phase 1b: rule-version archive (D4, approved) — DONE 2026-12-16
- `rules/rating_v1.json` renamed byte-for-byte to `rules/2026.12.1.json`; `rules/CURRENT` names the active version; `load_rules(version)` loads by stored version and rejects unknown, malformed or mismatched versions.
- Tests: a stored submission and a stored claim re-run under their stored version give identical results; an old decision stays reproducible after a hypothetical newer version ships (test data only). No rule numbers changed.

### Phase 2: OIDC sign-in and per-broker scoping (roadmap 2, approved via D1) — DONE 2026-12-16
- Recommended for a demo: a local mock OIDC provider in `docker-compose.yml`, JWT validation in `auth.py` with roles and `broker_id` taken from token claims, and a `broker_id` column with filtering on every read path. Keep the demo API keys behind a flag so the README demo still works.
- Tests for each 401/403 path, plus a test that broker A can never read broker B's submissions, claims, audit or portfolio.
- Done: RS256 JWT validation against JWKS (issuer, audience, expiry, subject), role and `broker_id` from claims, fail closed without `broker_id`, `"*"` = program-wide. Migration `0002` adds `broker_id` to submissions, claims and audit_events, and every read path filters on it. Demo keys are off unless `PD_ALLOW_API_KEYS=1` (compose sets it). Mock provider `ghcr.io/navikt/mock-oauth2-server:2.1.10` in compose, plus `scripts/demo_token.py`. 48 tests. Leftover: the compose and mock provider were not run locally (Docker daemon off), so check the first `docker compose up`; the frontend takes a pasted token, with no redirect login flow.

### Phase 3: pricing back-test (roadmap 3, approved via D2) — DONE 2026-12-16
- There is no historical loss data in the repo. Recommended: a seeded synthetic loss generator that is clearly labeled as synthetic, plus a pure `backtest.py` that reports expected vs. actual loss ratio by tier, class and state. Exposed as a script and a read-only Portfolio panel.
- The back-test **reports only**. It never changes rates. Any rate change it suggests goes to the owner.
- Done: `synthetic_world.json` and `synthetic_losses.py` hold the seeded generator, with planted NY, power generation and tier C deviations. `backtest.py` reports loss ratio and relativity to the book by tier, class and state, with a +/-15% tolerance and a 5-claim credibility floor (reporting knobs only). `GET /api/backtest` is scoped by broker, and there is `scripts/backtest.py` and a Portfolio panel. 56 tests.

### Phase 4: deploy (roadmap 4, **owner only for anything that spends money**) — IaC DONE 2026-12-16, apply is the owner's
- The lead may write infrastructure-as-code (Terraform for ECS Fargate + RDS + S3/CloudFront), a production Dockerfile, and a CI job that runs `terraform validate`/`plan` with no credentials.
- The lead will not run `apply`, create cloud resources, or push. The owner does that.
- **Owner decision 2026-12-16: not applied.** No money is spent on this demo; it is shown locally. The Terraform is kept as a reference for how production would run.
- Done: `infra/terraform` (VPC, ALB, ECS Fargate, ECR, RDS Postgres 16 with an RDS-managed secret, S3 + CloudFront with `/api/*` routed to the ALB), `backend/Dockerfile.prod`, and CI jobs for the image build and `terraform fmt`/`init -backend=false`/`validate`. The app gained `PGHOST`/`PGUSER`/`PGPASSWORD` URL building and `PD_CORS_ORIGINS`. Leftover: Terraform was not installed locally, so fmt and validate have run only in CI, which needs a remote (D5). `plan` needs AWS credentials, so it is owner-only. Owner steps are in `infra/README.md`.

### Phase 5: demo polish (lead decides) — DONE 2026-12-16 except screenshots
- Refresh screenshots, write a 5-minute demo script (`docs/DEMO.md`), fix the README test count and API table, and do a final pass for readability.
- Done: `docs/DEMO.md`. The README test count (59) and API table (11 routes, including `/api/backtest`) match the code. An end-to-end local run on SQLite passed: migrate, serve, seed 200 risks and 60 claims, back-test. Leftover: `docs/portfolio.png` and `docs/submissions.png` predate the broker column and back-test panel. Retake them from a running app; that needs a person or a browser session that can save image files.

## Decisions the owner needs to make

All five were approved as recommended on 2026-12-16 (see the CLAUDE.md decisions log).

| # | Question | Lead's recommendation | Blocks | Status |
|---|---|---|---|---|
| D1 | OIDC approach for the demo | Mock OIDC provider in docker-compose; keep the demo keys behind `PD_ALLOW_API_KEYS=1` | Phase 2 | Approved 2026-12-16 |
| D2 | Back-test data | Synthetic, seeded, labeled as synthetic | Phase 3 | Approved 2026-12-16 |
| D3 | Deploy scope | Lead writes IaC and validates it only; owner applies | Phase 4 | Approved 2026-12-16 |
| D4 | Keep old rule files so past decisions stay reproducible | Yes: `rules/<version>.json`, load by stored version, no change to any number | Principle 2 | Approved 2026-12-16 |
| D5 | Git remote / pushing | None for now; owner adds a remote when ready | CI actually running | Approved 2026-12-16 |

Phases 0, 1 and 5 do not depend on any of these, so the lead works on them first.
