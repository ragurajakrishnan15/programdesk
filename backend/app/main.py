from collections import Counter, defaultdict

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models, schemas
from .auth import require
from .claims import triage
from .db import get_db
from .rating import Decision, load_rules, rate

# The schema is owned by Alembic (backend/alembic). Run `alembic upgrade head`
# before starting the API; the Docker image does this on startup.

app = FastAPI(title="ProgramDesk API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def _audit(db: Session, entity_type: str, entity_id: str, action: str,
           rule_version: str, inp: dict, out: dict) -> None:
    db.add(models.AuditEvent(entity_type=entity_type, entity_id=entity_id, action=action,
                             rule_version=rule_version, input=inp, output=out))


def _submission_view(rec: models.Submission) -> dict:
    return {
        "id": rec.id,
        "created_at": rec.created_at.isoformat(),
        "business_name": rec.business_name,
        "state": rec.state,
        "business_class": rec.business_class,
        "decision": rec.decision,
        "premium": rec.premium,
        "tier": rec.tier,
        "risk_score": rec.risk_score,
        "rule_version": rec.rule_version,
        **rec.result,
    }


def _claim_view(rec: models.Claim) -> dict:
    return {
        "id": rec.id,
        "created_at": rec.created_at.isoformat(),
        "submission_id": rec.submission_id,
        "loss_type": rec.loss_type,
        "reported_amount": rec.reported_amount,
        "priority": rec.priority,
        "route": rec.route,
        "flags": rec.result["flags"],
        "reasons": rec.result["reasons"],
        "rule_version": rec.rule_version,
    }


def _create_submission(db: Session, body: schemas.SubmissionIn) -> models.Submission:
    payload = body.model_dump(mode="json")
    result = rate(payload)
    rec = models.Submission(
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
    _audit(db, "submission", rec.id, "rated", result.rule_version, payload, result.to_dict())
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
                      _=Depends(require("submissions:write"))):
    rec = _create_submission(db, body)
    db.commit()
    return _submission_view(rec)


@app.post("/api/submissions/batch", status_code=201)
def create_submissions_batch(body: schemas.BatchIn, db: Session = Depends(get_db),
                             _=Depends(require("submissions:write"))):
    """Rate many risks in one transaction, e.g. a broker's monthly bordereau."""
    recs = [_create_submission(db, item) for item in body.items]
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
def list_submissions(db: Session = Depends(get_db), _=Depends(require("submissions:read"))):
    rows = db.scalars(select(models.Submission).order_by(models.Submission.created_at.desc()).limit(100))
    return [_submission_view(r) for r in rows]


@app.get("/api/submissions/{submission_id}")
def get_submission(submission_id: str, db: Session = Depends(get_db),
                   _=Depends(require("submissions:read"))):
    rec = db.get(models.Submission, submission_id)
    if rec is None:
        raise HTTPException(404, "Submission not found")
    return _submission_view(rec)


@app.post("/api/claims", status_code=201)
def create_claim(body: schemas.ClaimIn, db: Session = Depends(get_db),
                 _=Depends(require("claims:write"))):
    policy_limit = None
    if body.submission_id:
        sub = db.get(models.Submission, body.submission_id)
        if sub is None:
            raise HTTPException(404, "Submission not found")
        if sub.decision == Decision.QUOTE:
            policy_limit = float(sub.payload["limit"])

    result = triage(body.model_dump(), policy_limit=policy_limit, rules=load_rules())
    payload = body.model_dump(mode="json")
    rec = models.Claim(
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
    _audit(db, "claim", rec.id, "triaged", result.rule_version, payload, result.to_dict())
    db.commit()
    return _claim_view(rec)


@app.get("/api/claims")
def list_claims(db: Session = Depends(get_db), _=Depends(require("claims:read"))):
    rows = db.scalars(
        select(models.Claim).order_by(models.Claim.priority, models.Claim.created_at.desc()).limit(200)
    )
    return [_claim_view(r) for r in rows]


@app.get("/api/audit/{entity_id}")
def audit_trail(entity_id: str, db: Session = Depends(get_db), _=Depends(require("audit:read"))):
    rows = db.scalars(
        select(models.AuditEvent).where(models.AuditEvent.entity_id == entity_id)
        .order_by(models.AuditEvent.id)
    )
    return [
        {"action": r.action, "rule_version": r.rule_version, "created_at": r.created_at.isoformat(),
         "input": r.input, "output": r.output}
        for r in rows
    ]


@app.get("/api/portfolio")
def portfolio(db: Session = Depends(get_db), _=Depends(require("portfolio:read"))):
    subs = db.scalars(select(models.Submission)).all()
    claims = db.scalars(select(models.Claim)).all()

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
