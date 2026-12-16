import os
from collections import Counter, defaultdict
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models, schemas
from .auth import Principal, require
from .backtest import backtest
from .claims import triage
from .db import get_db
from .rating import Decision, load_rules, rate
from .synthetic_losses import load_world, simulate_losses

# The schema is owned by Alembic (backend/alembic). Run `alembic upgrade head`
# before starting the API; the Docker image does this on startup.

app = FastAPI(title="ProgramDesk API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    # Comma-separated. In AWS the frontend and API share one CloudFront origin, so none are needed.
    allow_origins=[o.strip() for o in os.getenv("PD_CORS_ORIGINS", "http://localhost:5173").split(",")
                   if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


# Per-broker scoping. A broker-scoped caller (token with a broker_id) sees only its
# own broker's rows; program-wide callers (broker_id "*" or a demo API key) see all.
# Rows from another broker answer 404, not 403, so their existence does not leak.

def _scoped(stmt, model, who: Principal):
    return stmt if who.broker_id is None else stmt.where(model.broker_id == who.broker_id)


def _visible(rec, who: Principal) -> bool:
    return rec is not None and (who.broker_id is None or rec.broker_id == who.broker_id)


def _broker_for_write(requested: str | None, who: Principal) -> str | None:
    if who.broker_id is None:
        return requested
    if requested not in (None, who.broker_id):
        raise HTTPException(403, "Cannot write records for another broker")
    return who.broker_id


def _audit(db: Session, entity_type: str, entity_id: str, action: str,
           rule_version: str, inp: dict, out: dict, broker_id: str | None) -> None:
    db.add(models.AuditEvent(entity_type=entity_type, entity_id=entity_id, action=action,
                             rule_version=rule_version, input=inp, output=out,
                             broker_id=broker_id))


def _resolution_view(res: models.ReferralResolution | None, rec: models.Submission) -> dict | None:
    if res is None:
        return None
    # What the engine would have charged (tier-D referrals only), shown next to the human's premium.
    base, composite = rec.result.get("base_premium"), rec.result.get("composite")
    indicated = round(base * composite, 2) if base is not None and composite is not None else None
    return {
        "id": res.id,
        "created_at": res.created_at.isoformat(),
        "submission_id": res.submission_id,
        "decision": res.decision,
        "premium": res.premium,
        "indicated_premium": indicated,
        "reason": res.reason,
        "decided_by": res.decided_by,
        "rule_version": res.rule_version,
    }


def _resolutions_for(db: Session, ids: list[str]) -> dict[str, models.ReferralResolution]:
    if not ids:
        return {}
    rows = db.scalars(select(models.ReferralResolution)
                      .where(models.ReferralResolution.submission_id.in_(ids)))
    return {r.submission_id: r for r in rows}


def _submission_view(rec: models.Submission, res: models.ReferralResolution | None = None) -> dict:
    return {
        "id": rec.id,
        "created_at": rec.created_at.isoformat(),
        "broker_id": rec.broker_id,
        "business_name": rec.business_name,
        "state": rec.state,
        "business_class": rec.business_class,
        "decision": rec.decision,
        "premium": rec.premium,
        "tier": rec.tier,
        "risk_score": rec.risk_score,
        "rule_version": rec.rule_version,
        **rec.result,
        "resolution": _resolution_view(res, rec),
    }


def _claim_view(rec: models.Claim) -> dict:
    return {
        "id": rec.id,
        "created_at": rec.created_at.isoformat(),
        "broker_id": rec.broker_id,
        "submission_id": rec.submission_id,
        "loss_type": rec.loss_type,
        "reported_amount": rec.reported_amount,
        "priority": rec.priority,
        "route": rec.route,
        "flags": rec.result["flags"],
        "reasons": rec.result["reasons"],
        "rule_version": rec.rule_version,
    }


def _create_submission(db: Session, body: schemas.SubmissionIn, who: Principal) -> models.Submission:
    broker_id = _broker_for_write(body.broker_id, who)
    # The rating input is the risk only; who submitted it is stored alongside.
    payload = body.model_dump(mode="json", exclude={"broker_id"})
    result = rate(payload)
    rec = models.Submission(
        broker_id=broker_id,
        business_name=body.business_name,
        state=body.state.upper(),
        business_class=body.business_class,
        payload=payload,
        decision=result.decision,
        premium=result.premium,
        tier=result.tier,
        risk_score=result.risk_score,
        result=result.to_dict(),
        rule_version=result.rule_version,
    )
    db.add(rec)
    db.flush()
    _audit(db, "submission", rec.id, "rated", result.rule_version, payload, result.to_dict(), broker_id)
    return rec


@app.get("/api/health")
def health():
    return {"status": "ok", "rule_version": load_rules()["version"]}


@app.get("/api/rules")
def rules_summary():
    r = load_rules()
    return {
        "version": r["version"],
        "classes": {k: {"label": v["label"], "exposure_label": v["exposure_label"]}
                    for k, v in r["classes"].items()},
        "limits": [int(k) for k in r["limit_factors"]],
        "states": r["footprint_states"],
    }


@app.post("/api/submissions", status_code=201)
def create_submission(body: schemas.SubmissionIn, db: Session = Depends(get_db),
                      who: Principal = Depends(require("submissions:write"))):
    rec = _create_submission(db, body, who)
    db.commit()
    return _submission_view(rec)


@app.post("/api/submissions/batch", status_code=201)
def create_submissions_batch(body: schemas.BatchIn, db: Session = Depends(get_db),
                             who: Principal = Depends(require("submissions:write"))):
    """Rate many risks in one transaction, e.g. a broker's monthly bordereau."""
    recs = [_create_submission(db, item, who) for item in body.items]
    db.commit()
    decisions = Counter(r.decision for r in recs)
    return {
        "count": len(recs),
        "quote": decisions.get(Decision.QUOTE, 0),
        "refer": decisions.get(Decision.REFER, 0),
        "decline": decisions.get(Decision.DECLINE, 0),
        "total_premium": round(sum(r.premium or 0 for r in recs), 2),
        "ids": [r.id for r in recs],
    }


@app.get("/api/submissions")
def list_submissions(db: Session = Depends(get_db),
                     who: Principal = Depends(require("submissions:read"))):
    stmt = _scoped(select(models.Submission), models.Submission, who)
    rows = db.scalars(stmt.order_by(models.Submission.created_at.desc()).limit(100))
    rows = list(rows)
    resolutions = _resolutions_for(db, [r.id for r in rows])
    return [_submission_view(r, resolutions.get(r.id)) for r in rows]


@app.get("/api/referrals")
def list_referrals(status: Literal["open", "resolved"] = "open", db: Session = Depends(get_db),
                   who: Principal = Depends(require("submissions:read"))):
    """Work queue of referred submissions, oldest first. Open means no underwriter decision yet."""
    Sub, Res = models.Submission, models.ReferralResolution
    stmt = _scoped(select(Sub), Sub, who).where(Sub.decision == Decision.REFER)
    has_res = select(Res.id).where(Res.submission_id == Sub.id).exists()
    stmt = stmt.where(~has_res if status == "open" else has_res)
    rows = list(db.scalars(stmt.order_by(Sub.created_at, Sub.id).limit(100)))
    resolutions = _resolutions_for(db, [r.id for r in rows])
    return [_submission_view(r, resolutions.get(r.id)) for r in rows]


@app.post("/api/submissions/{submission_id}/resolution", status_code=201)
def resolve_referral(submission_id: str, body: schemas.ResolutionIn, db: Session = Depends(get_db),
                     who: Principal = Depends(require("referrals:resolve"))):
    """Record an underwriter's decision on a referral. The original rating stays as it was."""
    rec = db.get(models.Submission, submission_id)
    if not _visible(rec, who):
        raise HTTPException(404, "Submission not found")
    if rec.decision != Decision.REFER:
        raise HTTPException(409, "Only referred submissions can be resolved")
    if _resolutions_for(db, [rec.id]):
        raise HTTPException(409, "This referral is already resolved")
    res = models.ReferralResolution(
        submission_id=rec.id, broker_id=rec.broker_id, decision=body.decision,
        premium=body.premium, reason=body.reason, decided_by=who.subject,
        rule_version=rec.rule_version)
    db.add(res)
    try:
        db.flush()
    except IntegrityError:  # a concurrent request won the unique submission_id
        db.rollback()
        raise HTTPException(409, "This referral is already resolved") from None
    view = _resolution_view(res, rec)
    action = "referral_approved" if body.decision == "quote" else "referral_declined"
    _audit(db, "submission", rec.id, action, rec.rule_version,
           body.model_dump(), view, rec.broker_id)
    db.commit()
    return view


@app.get("/api/submissions/{submission_id}")
def get_submission(submission_id: str, db: Session = Depends(get_db),
                   who: Principal = Depends(require("submissions:read"))):
    rec = db.get(models.Submission, submission_id)
    if not _visible(rec, who):
        raise HTTPException(404, "Submission not found")
    return _submission_view(rec, db.scalar(select(models.ReferralResolution)
                                           .where(models.ReferralResolution.submission_id == rec.id)))


@app.post("/api/claims", status_code=201)
def create_claim(body: schemas.ClaimIn, db: Session = Depends(get_db),
                 who: Principal = Depends(require("claims:write"))):
    policy_limit = None
    if body.submission_id:
        sub = db.get(models.Submission, body.submission_id)
        if not _visible(sub, who):
            raise HTTPException(404, "Submission not found")
        if body.broker_id not in (None, sub.broker_id):
            raise HTTPException(422, "broker_id does not match the linked submission")
        broker_id = sub.broker_id
        if sub.decision == Decision.QUOTE:
            policy_limit = float(sub.payload["limit"])
    else:
        broker_id = _broker_for_write(body.broker_id, who)

    result = triage(body.model_dump(exclude={"broker_id"}), policy_limit=policy_limit, rules=load_rules())
    payload = body.model_dump(mode="json", exclude={"broker_id"})
    rec = models.Claim(
        broker_id=broker_id,
        submission_id=body.submission_id,
        loss_type=body.loss_type,
        reported_amount=body.reported_amount,
        priority=result.priority,
        route=result.route,
        payload=payload,
        result=result.to_dict(),
        rule_version=result.rule_version,
    )
    db.add(rec)
    db.flush()
    _audit(db, "claim", rec.id, "triaged", result.rule_version, payload, result.to_dict(), broker_id)
    db.commit()
    return _claim_view(rec)


@app.get("/api/claims")
def list_claims(db: Session = Depends(get_db), who: Principal = Depends(require("claims:read"))):
    stmt = _scoped(select(models.Claim), models.Claim, who)
    rows = db.scalars(stmt.order_by(models.Claim.priority, models.Claim.created_at.desc()).limit(200))
    return [_claim_view(r) for r in rows]


@app.get("/api/audit/{entity_id}")
def audit_trail(entity_id: str, db: Session = Depends(get_db),
                who: Principal = Depends(require("audit:read"))):
    stmt = select(models.AuditEvent).where(models.AuditEvent.entity_id == entity_id)
    rows = db.scalars(_scoped(stmt, models.AuditEvent, who).order_by(models.AuditEvent.id))
    return [
        {"action": r.action, "rule_version": r.rule_version, "created_at": r.created_at.isoformat(),
         "input": r.input, "output": r.output}
        for r in rows
    ]


@app.get("/api/portfolio")
def portfolio(db: Session = Depends(get_db), who: Principal = Depends(require("portfolio:read"))):
    subs = db.scalars(_scoped(select(models.Submission), models.Submission, who)).all()
    claims = db.scalars(_scoped(select(models.Claim), models.Claim, who)).all()

    by_class: dict[str, dict] = defaultdict(lambda: {"submissions": 0, "quoted": 0, "referred": 0,
                                                     "declined": 0, "written_premium": 0.0})
    for s in subs:
        row = by_class[s.business_class]
        row["submissions"] += 1
        row[{"quote": "quoted", "refer": "referred", "decline": "declined"}[s.decision]] += 1
        row["written_premium"] += s.premium or 0.0
    for row in by_class.values():
        row["written_premium"] = round(row["written_premium"], 2)

    total_premium = round(sum(s.premium or 0.0 for s in subs), 2)
    quoted = sum(1 for s in subs if s.decision == Decision.QUOTE)
    return {
        "submissions": len(subs),
        "quote_rate": round(quoted / len(subs), 3) if subs else 0.0,
        "written_premium": total_premium,
        "by_class": dict(by_class),
        "by_tier": dict(Counter(s.tier for s in subs if s.tier)),
        "claims": len(claims),
        "claims_by_priority": dict(Counter(c.priority for c in claims)),
        "claims_by_route": dict(Counter(c.route for c in claims)),
        "flagged_claims": sum(1 for c in claims if c.result["flags"]),
    }


BACKTEST_MAX_ROWS = 5000  # newest quoted submissions used; far above the ~200-risk demo book


@app.get("/api/backtest")
def pricing_backtest(seed: int = Query(7, ge=0, le=1_000_000), db: Session = Depends(get_db),
                     who: Principal = Depends(require("portfolio:read"))):
    """Back-test the quoted book against SYNTHETIC seeded losses. Read-only: reports, never reprices."""
    stmt = _scoped(select(models.Submission), models.Submission, who)
    rows = db.scalars(stmt.where(models.Submission.decision == Decision.QUOTE)
                      .order_by(models.Submission.created_at.desc(), models.Submission.id.desc())
                      .limit(BACKTEST_MAX_ROWS + 1)).all()
    truncated = len(rows) > BACKTEST_MAX_ROWS
    quoted = rows[:BACKTEST_MAX_ROWS]
    policies = [{"id": s.id, "premium": s.premium or 0.0, "tier": s.tier,
                 "business_class": s.business_class, "state": s.state} for s in quoted]
    world = load_world()
    return {
        "synthetic": True,
        "label": world["label"],
        "world_version": world["version"],
        "seed": seed,
        "truncated": truncated,
        "rule_versions": sorted({s.rule_version for s in quoted}),
        **backtest(policies, simulate_losses(policies, seed=seed, world=world)),
    }
