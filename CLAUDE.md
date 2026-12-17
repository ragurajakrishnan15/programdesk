# ProgramDesk: project brief for Claude Code

You are the project lead for ProgramDesk on the owner's behalf. Read this file first in every session. The owner is not reviewing each step, so you decide routine questions yourself and escalate only what is listed under "Escalate to the owner".

## The idea

ProgramDesk is a working demo of how a specialty insurance program runs end to end. It shows the work of a Program Software Engineer: submission intake, explainable underwriting, quote / refer / decline decisions, claims triage, and an audit trail on every decision. It is built to be demoed and to show engineering judgment, not to be a production insurance system.

Three principles define the product. Keep them intact in every change:

1. **Explainability first.** Every premium number traces to a named factor with a reason string. No black-box model.
2. **Versioned decisions.** Every rating and triage stores the rule version, so any past decision can be reproduced.
3. **Rules as data.** Thresholds, rates and factors live in `backend/app/rules/rating_v1.json`, not in code. Compliance or actuarial reviewers should be able to read that file without reading Python.

Other standing design rules:
- Rating and triage (`rating.py`, `claims.py`) are pure functions with no database access.
- Roles are enforced on the server (`auth.py`). The UI hiding a button is not enforcement.
- The same SQLAlchemy models run on Postgres 16 (production and CI) and SQLite (local and tests).

## Current state

- Backend: FastAPI in `backend/app/`. Routes live in `main.py`. 25 pytest tests pass on SQLite.
- Frontend: Vite + React in `frontend/src/`, with five views: Underwriting, Submissions, Claims, Portfolio, and an audit trail.
- Infra: `docker-compose.yml` (Postgres 16 + API) and `.github/workflows/ci.yml` (backend tests against Postgres 16, frontend build).
- Seed data: `scripts/seed_demo.py` creates about 200 risks and 60 claims.
- Rule version at handoff: `2026.12.1`.

## Roadmap (from the README, in priority order unless the owner says otherwise)

1. Alembic migrations for schema changes (the app currently uses `create_all` at startup).
2. Replace static API keys with OIDC sign-in and per-broker data scoping.
3. Pricing back-test against historical loss data.
4. Deploy: API to AWS ECS Fargate with RDS Postgres, frontend to S3 + CloudFront. **Written and validated only; not to be applied** (owner decision 2026-12-16: no spend, the demo runs locally).

**Owner's timeline:** no deadline. Work at a steady pace and favor finishing and polishing over speed.

**Audience:** the README frames this as a working demo of the stack from a Program Software Engineer posting. Optimize for a clean, explainable demo and readable code, not production hardening, unless the owner says otherwise.

<!-- OWNER: add anything that changes priority here. -->

**Decisions made by the owner:**
- Demo audience and no deadline, as above.
- No money is spent on this demo. It runs locally with `docker compose` and `npm run dev`. The AWS Terraform stays in the repo as a reference and is never applied. No free-tier hosting either.

## How to work

- Before a change, run `cd backend && pytest -q`. Before finishing, run it again and run `cd frontend && npm run build`. Both must pass.
- Add or update a test for any behavior change. Rating math changes need a test with the expected number worked out by hand in a comment.
- Keep changes small and in the existing style. No new dependencies unless the task needs them. Pin versions in `requirements.txt` and `package.json`.
- Never put real secrets in the repo. The demo keys in the README are intentional and are the only keys that should exist.
- Commit to a branch with a clear message. Do not push, merge, or open a PR unless the owner has said to in this file.

## Decide yourself (do not ask)

- Bug fixes, refactors inside the current design, test additions, and docs.
- Naming, file layout within the existing structure, and code style.
- Implementing a roadmap item once it is the next one in the list.
- Choosing libraries that are already in use, or the standard option when a new one is unavoidable.
- Reasonable interpretations of the README. Record each one in a short "Decisions" section at the bottom of this file with the date.

## Escalate to the owner (stop and ask, with a one-paragraph summary and your recommendation)

Only these. Anything else, decide and log it.

- **Changing pricing or underwriting outcomes**: tier cutoffs, rate values, factors, appetite classes, footprint states, referral thresholds. These are business and compliance decisions even though they are data.
- **Irreversible or shared-state actions**: deleting data, dropping tables, force-pushing, pushing to a remote, deploying anything, creating cloud resources, or spending money.
- **Security or access model changes**: role permissions, auth scheme, anything that loosens a 401/403.
- **Scope changes**: dropping or reordering roadmap items, or adding a feature that is not in this file.
- **Anything that would contradict a principle above** (e.g., an opaque scoring model, or a decision that cannot be reproduced from its stored rule version).
- **Ambiguity the codebase cannot resolve** where the two readings lead to different user-visible behavior.

When you escalate, do not stop the rest of the work. Finish everything that does not depend on the answer, then raise it.

## Decisions log

- 2026-12-16: Project brief created from the uploaded repository and README. No code changes yet beyond this file.
- 2026-12-16: Owner confirmed no deadline. Audience set to the demo framing in the README.
- 2026-12-16: Baseline verified: 25 pytest tests pass, frontend builds. Finish plan written to `docs/PLAN.md`; open owner decisions D1 to D5 are listed there.
- 2026-12-16: Folder was not a git repo. Lead will `git init` locally (no remote) so work can be committed on branches. Completed phases merge into local `main`; nothing is pushed.
- 2026-12-16: Owner asked for the project lead to run to completion and report only escalations, phase completions and blockers. `.claude/agents/project-lead.md` updated to match.
- 2026-12-16: Phase 0 done. Git repo initialised on `main` with a baseline commit; `.gitignore` covers node_modules, dist, caches, *.db, .venv. Line endings normalised to LF via `.gitattributes` so the Dockerfile and shell commands behave the same on Windows checkouts. No remote (see D5).
- 2026-12-16: Owner approved D1-D5 in docs/PLAN.md as recommended ("Approve all five", relayed by the coordinator session). D1: a mock local OIDC provider in docker-compose; the demo API keys stay available only behind `PD_ALLOW_API_KEYS=1`. D2: back-test uses synthetic, seeded loss data labelled as synthetic, and only reports; it never changes rates. D3: the lead writes and validates IaC only; the owner runs apply and creates any cloud resources. D4: keep every rule file as `rules/<version>.json` and load by stored version, with no change to any number. D5: no git remote, nothing pushed. Escalation rules still apply to anything beyond these.
- 2026-12-16: Phase 1 (Alembic). Pinned `alembic==1.20.1`. The migration `0001` matches the models exactly, uses only portable types, and was checked with autogenerate plus `alembic check`. `alembic/env.py` reads the same `DATABASE_URL` as the app. Batch mode is on for SQLite only. `create_all` was removed from `main.py`. The Docker CMD runs `alembic upgrade head` and then uvicorn. Local runs use `alembic upgrade head` followed by uvicorn, as in the README; the app deliberately does not auto-migrate on import. Databases created before migrations are marked with `alembic stamp 0001`, which avoids dropping data. Tests build the schema through a session fixture that runs `alembic upgrade head`. New tests check head revision, no model drift, and a downgrade/upgrade round trip on a separate SQLite file. CI runs `alembic upgrade head` and `alembic check` on Postgres 16 before pytest. compose now waits for a healthy Postgres before starting the API. Not verified on a local Postgres because the Docker daemon was not running; CI covers that path.
- 2026-12-16: Owner asked for model routing; agents scout/checker (Haiku), implementer/reviewer (Sonnet), architect (Opus), lead on Sonnet.
- 2026-12-16: D4 implemented. `rules/rating_v1.json` was renamed with no content change to `rules/2026.12.1.json`. New `rules/CURRENT` file names the active version. `load_rules(version)` loads by stored version, checks that the file's `version` field matches its name, and rejects path-like version strings. Principle 3's reference to `rating_v1.json` now means `rules/<version>.json`. No re-rate API endpoint was added because that would be new scope; reproducibility is proven by tests. No rate, factor or threshold changed.
- 2026-12-16: Phase 2 (OIDC and broker scoping, per D1). Pinned `pyjwt[crypto]==2.15.1` and `cryptography==50.0.2`. Tokens must be RS256-signed by a key in the JWKS and carry iss, aud, exp and sub. `role` and `broker_id` come from claims. The scoping choices fail closed. A token with no `broker_id` gets a 403. `"*"` marks program-wide staff. Demo API keys are program-wide and work only with `PD_ALLOW_API_KEYS=1`, which compose sets so the README demo keeps working. Another broker's record returns 404, not 403, so the API does not reveal it exists. Role permissions are unchanged. The broker is stored beside the rating input, not inside it, so rating and triage inputs and outputs are unchanged. Rows created before scoping have broker NULL and only program-wide callers see them. The seed script assigns brokers round-robin so the synthetic risks are identical to earlier seeds. The frontend accepts a pasted token instead of a full redirect login, which avoids a new dependency; `scripts/demo_token.py` fetches demo tokens.
- 2026-12-16: Phase 3 (back-test, per D2). The report does not invent a target loss ratio, which would be a business number. It reports each segment's loss ratio relative to the whole book, and that relativity sits near 1.0 when the rating factors are right. The flag tolerance (+/-15%) and credibility floor (5 claims) are reporting knobs only and affect no decision. Synthetic-world assumptions live in `app/synthetic_world.json`, separate from `rules/`, and the rating engine never reads them. They include planted deviations (NY 1.25, power generation 0.8, tier C 1.3) so the demo has findings. The back-test uses stored premiums and never reprices or writes. `GET /api/backtest` needs `portfolio:read` and is broker-scoped. This applies the approved Phase 3 plan and adds no new role or permission.
- 2026-12-16: Phase 4 (IaC only, per D3). Terraform for ECS Fargate with an ALB, ECR, RDS Postgres 16 and S3 + CloudFront. CloudFront routes `/api/*` to the ALB, so frontend and API share one HTTPS origin and need no CORS. The RDS password is RDS-managed in Secrets Manager, so it is never in state or the repo. Demo shortcuts, all documented: tasks in public subnets to avoid NAT cost, ALB admitting only CloudFront's prefix list, and local state. Demo keys are off by default in AWS. App changes: the DB URL can be built from PG* env vars with SQLAlchemy `URL.create`, which handles escaping, and CORS origins come from `PD_CORS_ORIGINS` with the default unchanged. Nothing was applied, initialised or pushed, and no credentials were used. Terraform was not installed locally, so `fmt` and `validate` run in CI only. `.terraform.lock.hcl` should be committed after the owner's first `init`.
- 2026-12-16: Phase 5 (polish). Added `docs/DEMO.md`. README counts and API table checked against the code. Local end-to-end run on SQLite passed (migrate, serve, seed, back-test). The demo script states that the back-test on the seeded book is noisy (about 40 claims). The synthetic world was not tuned to make the demo look cleaner. Screenshots are not refreshed; this is listed as leftover.
- 2026-12-16: Review cleanup (owner asked to fix the independent review's findings). `load_rules` uses `fullmatch` so a version with a trailing newline is rejected. The back-test is capped at `BACKTEST_MAX_ROWS = 5000` (well above the demo book, so results are unchanged), ordered deterministically, and reports `truncated`. Terraform `api_image_tag` has no default; deploys must pass the git SHA. Docs note that demo keys are program-wide and how to demo broker scoping, and `infra/README.md` lists demo-grade settings to harden (HTTP between CloudFront and the ALB, `--forwarded-allow-ips='*'`). No rate, permission or 401/403 change. 60 tests pass.
- 2026-12-16: Owner pushed `main` to github.com/ragurajakrishnan15/programdesk (feature branches stay local). Owner chose local-only demo with no AWS spend and no free-tier hosting; AWS IaC kept as reference, not applied.
- 2026-12-16: First full Docker run: Postgres 16 migrations 0001/0002 applied on startup, seed worked, mock OIDC tokens checked live (each broker sees only its records, cross-broker read 404, auditor write 403, bad token 401). Fixed two back-test UI bugs: "low credibility" pill was white on white (now grey), and the tier/class/state tables now share column widths. Screenshots retaken at 1280px from the live stack. Added `.claude/launch.json` for the frontend dev server.
- 2026-12-16: Owner approved four job-fit items. (1) CI confirmed green on GitHub. (2) README reframed as a standalone project with a CI badge, an "At a glance" section and a demo GIF; AWS is described as written and validated, not deployed. (3) New feature, owner-approved: underwriter referral queue. Resolutions live in their own table (migration 0003) with the submission's rule version and who decided; the original rating is never edited. New permission `referrals:resolve` was added for underwriters only, as part of the approved feature. Approved premiums are human decisions: stored with a mandatory reason, shown next to the engine's indicated premium where one exists. (4) Frontend tests with Vitest (14 tests), now run in CI. UI number and date formatting pinned to en-US (the browser locale showed limits as "$20,00,000").
- 2026-12-16: Owner asked for a realistic, polished platform to impress hiring engineers at an insurtech MGA, with freedom to add features and time until the next morning. I studied the company's public site for workflow patterns only; no name, copy or branding is reused. Added features: bind a quote (or an underwriter-approved referral) into a policy with a policy number and 12-month term (migration 0004); a Policies view laid out like a declarations page; a Desk with work queues and a decision feed; a read-only Rules sheet for compliance reviewers; submission search and pagination. New permission `policies:bind` is underwriter-only, part of the approved feature. Rating, triage and rule values are unchanged. The design direction is in `docs/DESIGN.md`.
- 2026-12-16: Owner asked for a public site in the spirit of the company's (structure studied, no style or copy reused) and asked whether the data layer was really there. Added a landing page at `#/` whose hero is a real engine rating, checked by a backend test so it cannot drift from the engine. Verified the full pipeline live: a submission entered in the UI was read back from Postgres `submissions` and `audit_events`. To make the database visible in the demo, added `GET /api/system` (any authenticated role, broker-scoped counts, no new permission) and a System view showing the engine version, migration revision against head, row counts and latest writes, plus Mermaid architecture and ER diagrams in the README. Fixed form labels not linked to their inputs, the worksheet total-row overlap, and a flaky referral-order test (same-timestamp rows).
- 2026-12-16: Owner asked for an innovative UI with good animations, then said smooth on every device beats effects. Built a pricing lab (live what-if re-rating under the submission's stored rule version, premium bridge, a ranked "what moves this price" list), a Ctrl+K command palette and j/k keyboard triage. Rating a hypothetical uses a new `POST /api/rate/preview`, which writes nothing and needs only `submissions:read`, so previews can never become decisions. Motion is limited to cheap transform/opacity effects of at most 380ms, as the performance budget in docs/DESIGN.md sets out. Measured on a 4x-throttled phone: no long tasks during re-rating. The production build reaches first paint in 1.3s on slow 4G (135 KB, 11 requests). Fixed a preview-cancellation bug where a request repeated right after a cancel joined the cancelled one and never settled; a regression test fails on the old code.
- 2026-12-16: Owner chose the navy and brass theme (navy structure, brass for money and the main action, serif display type from the device's own fonts so nothing new downloads). Owner asked for a dedicated UI/UX designer agent: `.claude/agents/ui-designer.md` on Opus, bound by the performance budget, accessibility floor and escalation rules, committing to `design/*` branches for the lead to merge. CI fix: compact limits printed "$1.0M" under Node 20's older ICU (and would on older browsers); `compactMoney` now sets `minimumFractionDigits: 0`, with a test.
- 2026-12-16: Owner asked the ui-designer agent to redesign the site. Direction "the underwriting room" (docs/DESIGN.md): nav grouped by job, a rule-version seal on every worksheet, audit event and Desk decision, a rating-slip worksheet with a brass premium plate, a navy Desk band, a split sign-in, and a landing page led by the three principles. No backend, rule or permission change, no new dependencies. Lead checked it: 72 frontend tests pass on Node 20, entry chunk 67 KB gzip, throttled phone lab run with no long tasks. Screenshots and demo GIF retaken.
- 2026-12-17: Owner disliked the "underwriting room" redesign and supplied a "Forest & Mint" UI spec to rebuild to, UI only. Built on branch `design/forest-mint`. Spec tokens, Fraunces / Inter / JetBrains Mono via pinned Fontsource packages (Public Sans removed), workstation restyled through token aliases, landing page rebuilt in the spec's section order. The spec's example marketing claims, partner logos, legal links and contact address were not used: they would be false for a demo and read as a real company. Every number on the page is engine output, checked by the new `test_landing_samples.py` (generator `scripts/gen_landing_samples.py`). Contrast deviations from the spec (focus ring, note colour) and a metric-matched font fallback are recorded in docs/DESIGN.md. No backend logic, rule, rating or permission change. 130 backend and 75 frontend tests pass (Node 20 too).
- 2026-12-17: Owner reversed the 2026-12-16 "local only, no AWS" decision for a 1 to 2 month public demo on free credits, then teardown (docs/DEPLOY_PLAN.md). Website on Vercel's free Hobby plan at a `.vercel.app` address; API, RDS and CloudFront on AWS on a new account's free-plan credits, about $63-66 a month. Owner chose sign-in option A: the one-click demo identities, so `allow_demo_api_keys = true` for this deployment only (default stays false). Built: CloudFront in front of the API only (the S3 site bucket is removed), a secret origin header checked by the ALB, proxy trust narrowed to the VPC, a $40 budget alarm measured before credits, a GitHub OIDC deploy role scoped to the `aws-demo` environment, a manual, approval-gated deploy workflow (deploy, seed, reset), and a Terraform-rendered `vercel.json`. The owner creates the accounts and runs apply; the lead never signs in to AWS or Vercel. Terraform was checked by hand (not installed locally); CI runs fmt and validate.
- 2026-12-17: Live at https://programdesk.vercel.app. The owner applied the Terraform (33 resources) in their existing AWS account. It has $139.95 in credits, valid to 2027-08-02. On Vercel, the root directory is `frontend`. The first deploy failed to assume the role because the repo uses GitHub's immutable OIDC subject (`repo:owner@id/name@id`); the role now trusts both subject forms, both pinned to this repo. The second deploy succeeded. Live checks passed:
  - Postgres 16.13, migration at head (0004), 200 seeded submissions.
  - No key or a wrong key returns 401; an auditor write returns 403.
  - The engine's premium is $12,741.84, and the pricing lab re-rates correctly.
  - No horizontal overflow at 375px.
  - Demo keys are program-wide, so broker scoping can't be shown with them online (as documented); it is covered by tests.
  Teardown is the owner's step after 1 to 2 months (infra/README.md). Fargate is 0.25 vCPU / 0.5 GB, so the estimate is about $55 a month.
