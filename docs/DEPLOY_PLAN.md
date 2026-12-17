# Deployment plan: Vercel + AWS free credits, 1 to 2 months

Updated 2026-12-17. **Status: approved by the owner on 2026-12-17, with sign-in option A (one-click demo identities). Phase 1 is built; Phase 2 is the owner's.** The step-by-step go-live guide is `infra/README.md`.

**How the build simplified Phase 1:**
- **Migrations:** each new API task runs `alembic upgrade head` before serving, as before, so there is no separate migration task. The service stays at one task.
- **Seeding:** the deploy workflow runs `scripts/seed_demo.py` over HTTPS with the demo keys, which option A turns on, so there is no separate seed task.
- **Reset:** a one-off ECS task runs `alembic downgrade base && alembic upgrade head`, then the workflow reseeds.
- **`vercel.json`:** Terraform renders it after apply, so no placeholder address is ever committed.
- **Not built:** Cognito, because option A was chosen.

This plan reverses the 2026-12-16 decision ("local only, no AWS, no free-tier hosting"), at the owner's request, for a short, free public demo.

## Summary

| | |
| --- | --- |
| Goal | A public ProgramDesk demo that hiring engineers can open from a link, for 1 to 2 months, then torn down |
| Website | **Vercel**, free Hobby plan, at `https://programdesk.vercel.app` (or the closest free name) |
| API, database, sign-in | **AWS us-east-1**, on a new account's free plan credits |
| Out-of-pocket cost | **$0** (see the cost section) |
| Build effort before go-live | about 2 days of my work, plus about 1 hour of the owner's setup |

## Architecture

```
Browser ──HTTPS──▶ Vercel (programdesk.vercel.app)
                    ├─ /            the React site (static build of frontend/)
                    └─ /api/*  ──rewrite, HTTPS──▶ CloudFront (AWS)
                                                     └─▶ ALB ──▶ ECS Fargate: FastAPI API
                                                                     └─▶ RDS Postgres 16 (private)
```

- **One address for the browser.** Vercel forwards `/api/*` to AWS, so the site and the API share an origin. There are no CORS changes, and the frontend keeps calling `/api` exactly as it does locally.
- **CloudFront stays in front of the API.** It provides the HTTPS endpoint for Vercel to call, using its free default certificate, so no domain or ACM certificate is needed. The load balancer accepts traffic only from CloudFront. A secret header that the ALB checks closes the gap of other CloudFront distributions.
- **The S3 website bucket in the current Terraform is turned off**, because Vercel serves the site instead.
- **Rating, triage, rules, permissions and data scoping are unchanged.** This is hosting only.

## Cost

AWS, us-east-1 list prices, estimated:

| Item | Per month |
| --- | --- |
| ECS Fargate, 1 task, 0.5 vCPU / 1 GB | ~$18 |
| Application Load Balancer | ~$18 |
| RDS Postgres db.t4g.micro, 20 GB | ~$15 |
| Public IPv4 addresses | ~$11 |
| CloudFront (API only), ECR, Secrets Manager, CloudWatch logs | under $3 |
| **AWS total** | **~$63–66** |
| Vercel Hobby (site and `.vercel.app` address) | $0 |

**Against the free plan credits** (new AWS accounts only):
- **1 month:** about $65, covered by the $100 sign-up credit.
- **2 months:** about $130, which needs the second $100. AWS grants it for completing setup activities in the console, so do these in week 1.
- **On the free plan, AWS does not charge the card.** If credits run out, the account is paused, not billed.
- A $40 budget alarm warns early in any case.
- Confirm the exact credit terms on AWS's Free Tier page when signing up, because published sources disagree on when credits expire.

**Not included:** a custom domain such as `programdesk.dev` costs about $12–20 a year, and the free credits don't cover it. The `.vercel.app` address is free.

## Decision needed: how reviewers sign in

Locally, the sign-in page's one-click "demo identity" buttons use the README's demo API keys. On AWS those keys are switched off, so the buttons would not work. Choose one:

| Option | Reviewer experience | Work | Trade-off |
| --- | --- | --- | --- |
| **A. Demo identities on** (recommended) | One click, the same as the local demo | ~0.5 day | The keys are already public in the README, so anyone with the link can act as any demo role and write fictional demo data. A reset task reseeds the database. Broker scoping and role permissions still apply per identity. |
| **B. Real sign-in (Cognito)** | Sign in with published demo usernames and passwords | ~2 days extra | Shows a real OIDC login, and `auth.py` already accepts Cognito tokens. In practice it is no more private than A, because the demo passwords are published. |

I recommend **A** for a 1 to 2 month hiring demo: reviewers get in with one click, and the data is fictional and resettable. This is an access-model decision under CLAUDE.md's escalation rules, so it is the owner's call.

## Phase 1: build (my work, about 2 days, $0, nothing applied)

1. **Terraform** (`infra/terraform/`):
   - Turn off the S3 website bucket behind a variable, keeping CloudFront for `/api/*` only.
   - Add the secret origin header between CloudFront and the ALB.
   - Narrow `--forwarded-allow-ips` to the VPC CIDR.
   - Add an AWS Budgets alarm at $40, emailed to the owner.
   - Validated in CI as today.
2. **`frontend/vercel.json`:** build settings (the Vite build of `frontend/`, empty `VITE_API_URL` so calls go to the same origin) and the `/api/*` rewrite. The CloudFront address is filled in after the AWS apply, because it doesn't exist until then.
3. **Deploy workflow** (`.github/workflows/deploy.yml`), manual trigger only, gated by a GitHub environment that needs the owner's approval:
   - Sign in to AWS with GitHub's OIDC provider. No AWS keys are stored in GitHub.
   - Build the API image, tag it with the git SHA, and push it to ECR.
   - Run `alembic upgrade head` as a one-off ECS task, and stop if it fails.
   - Roll the ECS service and wait for it to be stable.
   - Smoke test `GET /api/health` through CloudFront.
4. **Demo-data task:** a one-off ECS task that seeds the book with the existing seed logic, and doubles as the "reset" button.
5. **Sign-in:** option A sets `allow_demo_api_keys = true` for this deployment only. Option B adds a Cognito user pool, demo users and a login screen.
6. **Docs:** `infra/README.md` gets the exact go-live and teardown commands, and the README gets the live link once it exists.
7. Run all gates: backend and frontend tests (Node 20 too), the build, and `terraform validate`.

## Phase 2: go live (owner's steps, about 1 hour)

I never sign up, log in, or handle passwords or card details.

1. **AWS:** create a new account and choose the **Free plan**. Do the credit-earning activities in the console. Confirm the budget alarm email.
2. **AWS access for the deploy:** create the GitHub deploy role (I provide a one-command Terraform bootstrap), then run `terraform apply` and review the plan before saying yes.
3. **Deploy:** approve the deploy workflow in GitHub Actions, then run the demo-data task.
4. **Vercel:** create a Hobby account, import the GitHub repo with the root directory set to `frontend/`, and pick the project name. That name becomes `<name>.vercel.app`. I then commit the CloudFront address into `vercel.json`, and Vercel redeploys on push.

## Go-live checks

- The site loads at the Vercel address and shows the landing page's live appetite, which means `/api/rules` reached AWS.
- Each demo role signs in.
- A broker sees only their own records, and another broker's record returns 404.
- The auditor gets 403 on a write.
- Rate a risk, then find it in the audit trail and in the System view's row counts. The System view shows the migration at head.
- Pricing lab what-ifs work.
- A phone check of the site over mobile data.

## Running it (1 to 2 months)

- Check AWS Billing weekly. The budget alarm emails at $40.
- If the demo data gets messy, run the reset task.
- Redeploys come from the deploy workflow. Website changes deploy on push to `main`.

## Teardown (end of month 1 or 2; put the date in a calendar on launch day)

1. Set `deletion_protection = false` on RDS and apply, then run `terraform destroy`. This removes every AWS resource and stops all AWS charges.
2. Delete the RDS final snapshot, unless you want to keep it (a few cents a month).
3. In Vercel, either delete the project or leave the site up. Without the API, the landing page still renders and says the API isn't running, but sign-in won't work.
4. Close the AWS account or downgrade it, so it can't move onto a paid plan later.
5. The README goes back to "run it locally". The Terraform stays in the repo as the reference.

## Risks

| Risk | Mitigation |
| --- | --- |
| Credits run out before 2 months | Earn the second $100 in week 1. On the free plan, the account pauses instead of billing. Budget alarm at $40. |
| Public writes with option A | Data is fictional, scoped and audited. The reset task restores the demo book. |
| The `.vercel.app` name is taken | Pick the closest free name at Vercel import time. |
| Forgetting teardown | Calendar date on launch day. The free plan also stops at 6 months. |

## Owner decisions

1. Approve this plan: Vercel for the website, AWS free credits for the backend, 1 to 2 months, then teardown.
2. Sign-in option A (one-click demo identities, recommended) or B (Cognito).
