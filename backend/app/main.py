import os
import re
import uuid
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from alembic.config import Config as AlembicConfig
from alembic.script import ScriptDirectory
from sqlalchemy import func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models, rating as rating_mod, schemas
from .auth import Principal, require
from .backtest import backtest
from .claims import triage
from .db import engine, get_db
from .rating import Decision, current_version, load_rules, rate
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
    expose_headers=["X-Total-Count"],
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


def _policies_for(db: Session, ids: list[str]) -> dict[str, models.Policy]:
    if not ids:
        return {}
    rows = db.scalars(select(models.Policy).where(models.Policy.submission_id.in_(ids)))
    return {p.submission_id: p for p in rows}


def _is_bindable(rec: models.Submission, res: models.ReferralResolution | None,
                 pol: models.Policy | None) -> bool:
    """A quote, or a referral an underwriter approved, that has not been bound yet."""
    if pol is not None:
        return False
    return rec.decision == Decision.QUOTE or (
        rec.decision == Decision.REFER and res is not None and res.decision == "quote")


def _submission_view(rec: models.Submission, res: models.ReferralResolution | None = None,
                     pol: models.Policy | None = None) -> dict:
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
        "exposure": rec.payload.get("exposure"),
        "input": rec.payload,  # the stored rating input, so the pricing lab can start from it
        **rec.result,
        "resolution": _resolution_view(res, rec),
        "policy": {"id": pol.id, "policy_number": pol.policy_number} if pol else None,
        "bindable": _is_bindable(rec, res, pol),
    }


def _views(db: Session, rows: list[models.Submission]) -> list[dict]:
    """Submission views for a list, with one query each for resolutions and policies."""
    ids = [r.id for r in rows]
    resolutions, policies = _resolutions_for(db, ids), _policies_for(db, ids)
    return [_submission_view(r, resolutions.get(r.id), policies.get(r.id)) for r in rows]


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _policy_status(pol: models.Policy, today: date) -> str:
    if pol.effective_date > today:
        return "pending"
    return "in_force" if today < pol.expiration_date else "expired"


def _policy_view(pol: models.Policy, sub: models.Submission) -> dict:
    return {
        "id": pol.id,
        "policy_number": pol.policy_number,
        "submission_id": pol.submission_id,
        "business_name": sub.business_name,
        "business_class": sub.business_class,
        "state": sub.state,
        "broker_id": pol.broker_id,
        "premium": pol.premium,
        "premium_source": pol.premium_source,
        "tier": pol.tier,
        "effective_date": pol.effective_date.isoformat(),
        "expiration_date": pol.expiration_date.isoformat(),
        "status": _policy_status(pol, _today()),
        "rule_version": pol.rule_version,
        "bound_by": pol.bound_by,
        "created_at": pol.created_at.isoformat(),
    }


def _claim_view(rec: models.Claim, sub: models.Submission | None = None,
                pol: models.Policy | None = None) -> dict:
    return {
        "policy_number": pol.policy_number if pol else None,
        "policy_id": pol.id if pol else None,
        "business_name": sub.business_name if sub else None,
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


_APP_DIR = os.path.dirname(os.path.abspath(__file__))


def _alembic_head() -> str | None:
    """The newest revision in the migration scripts (backend/alembic/versions)."""
    cfg = AlembicConfig(os.path.join(_APP_DIR, "..", "alembic.ini"))
    return ScriptDirectory.from_config(cfg).get_current_head()


@app.get("/api/system")
def system_info(db: Session = Depends(get_db), who: Principal = Depends(require("submissions:read"))):
    """Where the data lives: database engine, migration state and row counts.

    Every table has a broker_id column, so counts use the same `_scoped` filter as the
    list endpoints. A broker-scoped caller sees only its own counts and audit events.
    """
    dialect = engine.dialect.name
    version = db.scalar(text("select sqlite_version()" if dialect == "sqlite" else "select version()"))
    if dialect == "sqlite":
        version = f"SQLite {version}"
    else:
        version = " ".join(str(version).split()[:2])  # "PostgreSQL 16.4"
    try:
        revision = db.scalar(text("select version_num from alembic_version"))
    except Exception:  # table missing: database was never migrated
        db.rollback()
        revision = None
    head = _alembic_head()
    tables = [
        {"table": m.__tablename__,
         "rows": db.scalar(_scoped(select(func.count()).select_from(m), m, who))}
        for m in (models.Submission, models.ReferralResolution, models.Policy,
                  models.Claim, models.AuditEvent)
    ]
    latest = db.scalars(_scoped(select(models.AuditEvent), models.AuditEvent, who)
                        .order_by(models.AuditEvent.id.desc()).limit(5))
    return {
        "database": {"dialect": dialect, "version": version},
        "migration": {"revision": revision, "head": head, "up_to_date": revision == head},
        "rule_version": load_rules()["version"],
        "tables": tables,
        "latest_audit_events": [
            {"id": e.id, "created_at": e.created_at.isoformat(), "entity_type": e.entity_type,
             "action": e.action, "rule_version": e.rule_version}
            for e in latest
        ],
    }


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


def _rules_or_http_error(version: str | None) -> dict:
    """Load a rule version, mapping failures to HTTP: unknown is 404, invalid is 422."""
    try:
        return load_rules(version)
    except KeyError as exc:  # before LookupError, which is KeyError's parent
        raise HTTPException(422, f"Rule file is invalid: {exc}") from None
    except LookupError:
        raise HTTPException(404, "Unknown rule version") from None
    except ValueError as exc:
        if str(exc).startswith("Invalid rule version"):
            raise HTTPException(422, "Invalid rule version") from None
        raise HTTPException(422, f"Rule file is invalid: {exc}") from None


@app.get("/api/rules/detail")
def rules_detail(version: str | None = None, who: Principal = Depends(require("submissions:read"))):
    """The full rule sheet for a version, as stored: what compliance reviewers read."""
    folder = rating_mod.RULES_DIR
    versions = sorted((p.stem for p in folder.glob("*.json")),
                      key=lambda v: [int(n) for n in re.findall(r"\d+", v)], reverse=True)
    rules = _rules_or_http_error(version)
    return {"current": current_version(), "versions": versions, "version": rules["version"],
            "rules": rules}


@app.post("/api/rate/preview")
def rate_preview(body: schemas.RatePreviewIn, who: Principal = Depends(require("submissions:read"))):
    """What-if rating. Runs the same engine under the chosen rule version and writes nothing:
    no submission row and no audit event, because a preview is not a decision."""
    rules = _rules_or_http_error(body.rule_version)
    payload = body.model_dump(mode="json", exclude={"broker_id", "rule_version"})
    result = rate(payload, rules)
    return {"business_name": body.business_name, "state": payload["state"].upper(),
            "business_class": body.business_class, "exposure": payload["exposure"],
            **result.to_dict()}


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
def list_submissions(response: Response,
                     q: str | None = Query(None, max_length=200),
                     decision: Literal["quote", "refer", "decline"] | None = None,
                     business_class: schemas.BusinessClass | None = None,
                     state: str | None = Query(None, min_length=2, max_length=2),
                     limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0),
                     db: Session = Depends(get_db),
                     who: Principal = Depends(require("submissions:read"))):
    """Newest first. The body is a plain list; X-Total-Count carries the filtered total."""
    Sub = models.Submission
    stmt = _scoped(select(Sub), Sub, who)
    if q:
        stmt = stmt.where(func.lower(Sub.business_name).contains(q.lower(), autoescape=True))
    if decision:
        stmt = stmt.where(Sub.decision == decision)
    if business_class:
        stmt = stmt.where(Sub.business_class == business_class)
    if state:
        stmt = stmt.where(Sub.state == state.upper())
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = list(db.scalars(stmt.order_by(Sub.created_at.desc(), Sub.id.desc()).limit(limit).offset(offset)))
    response.headers["X-Total-Count"] = str(total)
    return _views(db, rows)


@app.get("/api/referrals")
def list_referrals(status: Literal["open", "resolved"] = "open", db: Session = Depends(get_db),
                   who: Principal = Depends(require("submissions:read"))):
    """Work queue of referred submissions, oldest first. Open means no underwriter decision yet."""
    Sub, Res = models.Submission, models.ReferralResolution
    stmt = _scoped(select(Sub), Sub, who).where(Sub.decision == Decision.REFER)
    has_res = select(Res.id).where(Res.submission_id == Sub.id).exists()
    stmt = stmt.where(~has_res if status == "open" else has_res)
    rows = list(db.scalars(stmt.order_by(Sub.created_at, Sub.id).limit(100)))
    return _views(db, rows)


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
    return _views(db, [rec])[0]


def _bind_source(rec: models.Submission, res: models.ReferralResolution | None) -> tuple[float, str]:
    if rec.decision == Decision.QUOTE:
        return rec.premium, "rated"
    if rec.decision == Decision.REFER and res is not None and res.decision == "quote":
        return res.premium, "underwriter"
    raise HTTPException(409, "Only quoted risks can be bound")


def _add_years(d: date, years: int) -> date:
    try:
        return d.replace(year=d.year + years)
    except ValueError:  # Feb 29 -> Feb 28
        return d.replace(year=d.year + years, day=28)


@app.post("/api/submissions/{submission_id}/bind", status_code=201)
def bind_policy(submission_id: str, body: schemas.BindIn | None = None, db: Session = Depends(get_db),
                who: Principal = Depends(require("policies:bind"))):
    """Bind a quote (or an underwriter-approved referral) into a one-year policy."""
    body = body or schemas.BindIn()
    rec = db.get(models.Submission, submission_id)
    if not _visible(rec, who):
        raise HTTPException(404, "Submission not found")
    res = _resolutions_for(db, [rec.id]).get(rec.id)
    premium, source = _bind_source(rec, res)
    if _policies_for(db, [rec.id]):
        raise HTTPException(409, "This submission is already bound")
    today = _today()
    effective = body.effective_date or today
    if effective < today - timedelta(days=30) or effective > today + timedelta(days=90):
        raise HTTPException(422, "effective_date must be within 30 days back and 90 days ahead of today")

    for _ in range(5):  # a policy number collision is very unlikely; retry with a new id
        pol_id = uuid.uuid4().hex
        pol = models.Policy(
            id=pol_id, policy_number=f"PD-{effective.year}-{pol_id[:6].upper()}",
            submission_id=rec.id, broker_id=rec.broker_id, premium=premium, premium_source=source,
            tier=rec.tier, effective_date=effective, expiration_date=_add_years(effective, 1),
            bound_by=who.subject, rule_version=rec.rule_version)
        db.add(pol)
        try:
            db.flush()
            break
        except IntegrityError:
            db.rollback()
            if _policies_for(db, [submission_id]):  # a concurrent request bound it first
                raise HTTPException(409, "This submission is already bound") from None
    else:
        raise HTTPException(409, "Could not allocate a policy number, try again")
    view = _policy_view(pol, rec)
    inp = body.model_dump(mode="json")
    _audit(db, "policy", pol.id, "bound", rec.rule_version, inp, view, rec.broker_id)
    _audit(db, "submission", rec.id, "bound", rec.rule_version, inp, view, rec.broker_id)
    db.commit()
    return view


_POLICY_STATUS = Literal["in_force", "pending", "expired"]


@app.get("/api/policies")
def list_policies(q: str | None = Query(None, max_length=200), status: _POLICY_STATUS | None = None,
                  db: Session = Depends(get_db), who: Principal = Depends(require("submissions:read"))):
    Pol, Sub = models.Policy, models.Submission
    stmt = _scoped(select(Pol, Sub).join(Sub, Sub.id == Pol.submission_id), Pol, who)
    if q:
        needle = q.lower()
        stmt = stmt.where(func.lower(Sub.business_name).contains(needle, autoescape=True)
                          | func.lower(Pol.policy_number).contains(needle, autoescape=True))
    today = _today()
    if status == "pending":
        stmt = stmt.where(Pol.effective_date > today)
    elif status == "in_force":
        stmt = stmt.where(Pol.effective_date <= today, Pol.expiration_date > today)
    elif status == "expired":
        stmt = stmt.where(Pol.expiration_date <= today, Pol.effective_date <= today)
    rows = db.execute(stmt.order_by(Pol.created_at.desc(), Pol.id.desc()).limit(200)).all()
    return [_policy_view(p, s) for p, s in rows]


@app.get("/api/policies/{policy_id}")
def get_policy(policy_id: str, db: Session = Depends(get_db),
               who: Principal = Depends(require("submissions:read"))):
    pol = db.get(models.Policy, policy_id)
    if not _visible(pol, who):
        raise HTTPException(404, "Policy not found")
    sub = db.get(models.Submission, pol.submission_id)
    return {**_policy_view(pol, sub), "submission": _views(db, [sub])[0]}


_LOSS_LABEL = {"property_fire": "property", "business_interruption": "business interruption",
               "liability_slip_fall": "liability", "equipment_breakdown": "equipment breakdown"}


def _money(x) -> str:
    return f"${x:,.2f}"


def _summary(ev: models.AuditEvent, sub_names: dict[str, str]) -> str:
    out, inp = ev.output or {}, ev.input or {}
    name = inp.get("business_name") or out.get("business_name") or sub_names.get(ev.entity_id, "a risk")
    if ev.action == "rated":
        if out.get("decision") == "quote":
            return f"Rated {name}: quote, {_money(out['premium'])}"
        return f"Rated {name}: {out.get('decision')}"
    if ev.action == "referral_approved":
        return f"Referral approved for {name} at {_money(out['premium'])}"
    if ev.action == "referral_declined":
        return f"Referral declined for {name}"
    if ev.action == "bound":
        return f"Bound {out.get('policy_number')} for {name}"
    if ev.action == "triaged":
        loss = _LOSS_LABEL.get(inp.get("loss_type"), str(inp.get("loss_type", "")).replace("_", " "))
        article = "an" if loss[:1].lower() in "aeiou" else "a"
        return f"Triaged {article} {loss} claim: {out.get('priority')}, {str(out.get('route', '')).replace('_', ' ')}"
    return f"{ev.action} on {ev.entity_type}"


@app.get("/api/desk")
def desk(db: Session = Depends(get_db), who: Principal = Depends(require("submissions:read"))):
    """One-screen summary of the underwriter's work, scoped to the caller's broker."""
    Sub, Res, Pol = models.Submission, models.ReferralResolution, models.Policy
    has_res = select(Res.id).where(Res.submission_id == Sub.id).exists()
    has_approval = select(Res.id).where(Res.submission_id == Sub.id, Res.decision == "quote").exists()
    has_pol = select(Pol.id).where(Pol.submission_id == Sub.id).exists()

    def count(*conds):
        return db.scalar(_scoped(select(func.count()).select_from(Sub), Sub, who).where(*conds))

    today = _today()
    in_force = (Pol.effective_date <= today, Pol.expiration_date > today)
    pol_stmt = _scoped(select(func.count(), func.coalesce(func.sum(Pol.premium), 0.0)), Pol, who)
    n_force, premium = db.execute(pol_stmt.where(*in_force)).one()
    claims = _scoped(select(func.count()).select_from(models.Claim), models.Claim, who)

    events = list(db.scalars(_scoped(select(models.AuditEvent), models.AuditEvent, who)
                             .where(models.AuditEvent.entity_type != "policy")  # "bound" is on the submission too
                             .order_by(models.AuditEvent.id.desc()).limit(12)))
    sub_ids = [e.entity_id for e in events if e.entity_type == "submission"]
    names = {}
    if sub_ids:
        names = {r.id: r.business_name for r in db.scalars(select(Sub).where(Sub.id.in_(sub_ids)))}
    return {
        "open_referrals": count(Sub.decision == Decision.REFER, ~has_res),
        "quotes_to_bind": count(~has_pol, (Sub.decision == Decision.QUOTE)
                                | ((Sub.decision == Decision.REFER) & has_approval)),
        "policies_in_force": n_force,
        "premium_in_force": round(float(premium), 2),
        "p1_claims": db.scalar(claims.where(models.Claim.priority == "P1")),
        "recent": [{"created_at": e.created_at.isoformat(), "entity_type": e.entity_type,
                    "entity_id": e.entity_id, "action": e.action, "rule_version": e.rule_version,
                    "summary": _summary(e, names)} for e in events],
    }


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
    rows = list(rows)
    # Two batched lookups for the linked insured and policy; same broker as the claim by construction.
    ids = [r.submission_id for r in rows if r.submission_id]
    subs = {x.id: x for x in db.scalars(select(models.Submission).where(models.Submission.id.in_(ids)))} if ids else {}
    pols = _policies_for(db, ids)
    return [_claim_view(r, subs.get(r.submission_id), pols.get(r.submission_id)) for r in rows]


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
