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
4. Deploy: API to AWS ECS Fargate with RDS Postgres, frontend to S3 + CloudFront.

**Owner's timeline:** no deadline. Work at a steady pace and favor finishing and polishing over speed.

**Audience:** the README frames this as a working demo of the stack from a Program Software Engineer posting. Optimize for a clean, explainable demo and readable code, not production hardening, unless the owner says otherwise.

<!-- OWNER: add anything that changes priority here. -->

**Decisions made by the owner:**
- Demo audience and no deadline, as above.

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
