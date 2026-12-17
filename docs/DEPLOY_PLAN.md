# Deployment plan

Written 2026-12-17. This is a plan, not a change: nothing here has been applied, and no cloud account has been touched.

**Standing owner decision (2026-12-16):** the demo runs locally and no money is spent; the AWS Terraform stays in the repo as a reference and is never applied; no free-tier hosting. Phase 1 below fits that decision. Phases 2 and 3 only happen if the owner changes it.

## Where things stand

| Piece | State |
| --- | --- |
| Local stack | `docker compose up` runs Postgres 16, the API (migrates on start) and a mock OIDC sign-in server. The frontend runs separately with `npm run dev`. |
| CI | GitHub Actions: backend tests on Postgres 16 with `alembic check`, frontend tests and build, the production API image build, and `terraform validate`. No deploy step. |
| AWS code | `infra/terraform/`: ECS Fargate behind an ALB, ECR, RDS Postgres 16 (password in Secrets Manager), S3 + CloudFront with `/api/*` routed to the ALB. Validated, never applied. See `infra/README.md`. |

**Gaps before any public deploy**
1. **No way to sign in on AWS.** `oidc_issuer` is empty and demo keys are off by default, which is correct for a public site, but it leaves no identity provider at all. The mock OIDC server is a local-only tool and must not be exposed.
2. **No deploy pipeline.** Image push, migration rollout and the frontend upload are manual commands.
3. **Demo data.** `seed_demo.py` seeds through the API with a demo key, which is off in AWS.
4. **Hardening items** already listed in `infra/README.md`: HTTP between CloudFront and the ALB, `--forwarded-allow-ips='*'`, local Terraform state.
5. **No cost guardrail**, such as a budget alarm.

## Phase 1: a one-command local release (no cost, fits the current decision)

Goal: a reviewer clones the repo, runs one command, and gets the full demo on one port.

1. Add a `web` service to `docker-compose.yml`: a multi-stage build of the frontend served by nginx, which proxies `/api` to the API. This is the same single-origin shape as CloudFront on AWS, so no CORS settings change.
2. Add an optional one-shot `seed` service (a compose profile) that runs `scripts/seed_demo.py` against the API, so the book is not empty on first start.
3. Tag releases (`v1.0.0` and up) on `main`, with a short CHANGELOG entry. CI already builds the API image on every push, so each tag is a tested build.
4. Update README "Run it": `docker compose --profile seed up --build`, then open `http://localhost:8080`, or whichever port is chosen.
5. Check: a clean clone on a machine with only Docker runs the demo, sign-in works through the mock OIDC server, and the System view shows migration head and row counts.

Effort: about half a day. Risk: low. Nothing leaves the machine.

## Phase 2: make the AWS code deployable (code only; still no spend)

All of this is written and validated in CI, but not applied.

1. **Sign-in:** add an Amazon Cognito user pool and app client to the Terraform. Cognito's issuer, JWKS URL and audience fill the existing `oidc_*` variables. `role` and `broker_id` become custom attributes that a pre-token-generation Lambda copies into the token. The API already reads exactly these claims, so `auth.py` does not change.
   *Escalation:* this changes the auth scheme on AWS, so the owner approves before it is built.
2. **HTTPS end to end:** an ACM certificate and an HTTPS listener on the ALB, the CloudFront origin set to https-only, and a secret origin header the ALB checks. Narrow `--forwarded-allow-ips` to the VPC CIDR.
3. **Remote state:** an S3 backend with a DynamoDB lock table, created once by a small bootstrap stack.
4. **Deploy pipeline** as a GitHub Actions workflow that runs only on manual dispatch or a release tag:
   - Authenticate to AWS through GitHub's OIDC provider, which assumes a deploy role. No long-lived AWS keys are stored in GitHub.
   - Build the API image, tag it with the git SHA, and push it to ECR.
   - Run `alembic upgrade head` as a one-off ECS task, and stop if it fails.
   - Update the ECS service to the new task definition and wait for it to become stable.
   - Build the frontend with `VITE_API_URL=` (same origin), sync it to S3, and invalidate CloudFront.
   - Smoke test: `GET /api/health` and the landing page through CloudFront.
   - The workflow is protected by a GitHub environment that needs the owner's approval.
5. **Demo data:** a one-off ECS task that seeds directly through SQLAlchemy, not through the HTTP API with a demo key, so demo keys stay off in public.
6. **Guardrails:** an AWS Budgets alarm, for example at $25 and $50 a month, sent by email to the owner, plus CloudWatch alarms on ALB 5xx errors and RDS CPU.

Effort: 2 to 3 days. Risk: medium, mostly around Cognito claim mapping. The API code needs no change beyond the forwarded-IPs setting.

## Phase 3: go live on AWS (owner only, costs money)

**Rough cost, us-east-1 list prices, one task and the smallest RDS:**

| Item | Cost |
| --- | --- |
| Fargate 0.5 vCPU / 1 GB | ~$18 |
| ALB | ~$18 |
| RDS db.t4g.micro + 20 GB | ~$15 |
| Public IPv4 addresses | ~$11 |
| CloudFront, S3, ECR, Secrets Manager, CloudWatch, Cognito (under 10k users) | under $5 |

That totals about **$65 to $70 a month**. Check it in the AWS Pricing Calculator before applying. Tearing down (step 7) stops the charges. RDS keeps a final snapshot, which costs a few cents a month until deleted.

**Steps**
1. The owner creates or chooses the AWS account and sets the budget alarm first.
2. Bootstrap the remote state, then run `terraform plan` and review it, then `terraform apply`.
3. Create the Cognito demo users (an underwriter, an adjuster, an auditor and one broker each), with their `role` and `broker_id` attributes.
4. Run the deploy workflow for the release tag, then the seed task.
5. **Verify:**
   - Sign in as each role.
   - A broker sees only their own records, and another broker's record returns 404.
   - The auditor gets 403 on writes.
   - The System view shows the migration at head.
   - Rate one risk and find it in the audit trail.
6. **Rollback:** redeploy the previous git SHA. Migrations are additive and the app tolerates the previous schema, so rolling back the app does not need a down-migration. Database rollback uses RDS point-in-time restore.
7. **Teardown:** RDS has `deletion_protection` on, so set it to false and apply first; then `terraform destroy`. Delete the final snapshot if it is not wanted.

## Decisions for the owner

1. **Phase 1 only (recommended):** keeps the no-spend decision, and gives reviewers a one-command demo that runs the same single-origin shape as production.
2. **Phases 1 and 2:** adds the Cognito auth change, which needs approval, and a deploy pipeline, still at no cost. This shows the full release path in code.
3. **All three phases:** about $65 to $70 a month while it runs. This reverses the 2026-12-16 no-spend decision.
