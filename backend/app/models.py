import uuid
from datetime import date, datetime, timezone

from sqlalchemy import JSON, Date, DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _id() -> str:
    return uuid.uuid4().hex


class Submission(Base):
    __tablename__ = "submissions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    broker_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    business_name: Mapped[str] = mapped_column(String(200))
    state: Mapped[str] = mapped_column(String(2))
    business_class: Mapped[str] = mapped_column(String(40))
    payload: Mapped[dict] = mapped_column(JSON)
    decision: Mapped[str] = mapped_column(String(10), index=True)
    premium: Mapped[float | None] = mapped_column(Float, nullable=True)
    tier: Mapped[str | None] = mapped_column(String(2), nullable=True)
    risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    result: Mapped[dict] = mapped_column(JSON)
    rule_version: Mapped[str] = mapped_column(String(32))


class ReferralResolution(Base):
    """An underwriter's decision on a referred submission. The original rating is never edited."""

    __tablename__ = "referral_resolutions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    submission_id: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    broker_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    decision: Mapped[str] = mapped_column(String(10))  # "quote" or "decline"
    premium: Mapped[float | None] = mapped_column(Float, nullable=True)
    reason: Mapped[str] = mapped_column(String(500))
    decided_by: Mapped[str] = mapped_column(String(200))
    rule_version: Mapped[str] = mapped_column(String(32))


class Policy(Base):
    """A quote bound into a policy by an underwriter. One per submission; the rating is never edited."""

    __tablename__ = "policies"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    policy_number: Mapped[str] = mapped_column(String(20), unique=True)
    submission_id: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    broker_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    premium: Mapped[float] = mapped_column(Float)
    premium_source: Mapped[str] = mapped_column(String(12))  # "rated" or "underwriter"
    tier: Mapped[str | None] = mapped_column(String(2), nullable=True)
    effective_date: Mapped[date] = mapped_column(Date)
    expiration_date: Mapped[date] = mapped_column(Date)
    bound_by: Mapped[str] = mapped_column(String(200))
    rule_version: Mapped[str] = mapped_column(String(32))


class Claim(Base):
    __tablename__ = "claims"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_id)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    broker_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    submission_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    loss_type: Mapped[str] = mapped_column(String(40))
    reported_amount: Mapped[float] = mapped_column(Float)
    priority: Mapped[str] = mapped_column(String(4), index=True)
    route: Mapped[str] = mapped_column(String(40))
    payload: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict] = mapped_column(JSON)
    rule_version: Mapped[str] = mapped_column(String(32))


class AuditEvent(Base):
    """Append-only log of every decision: what came in, what went out, which rules ran."""

    __tablename__ = "audit_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    entity_type: Mapped[str] = mapped_column(String(20))
    entity_id: Mapped[str] = mapped_column(String(32), index=True)
    broker_id: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(40))
    rule_version: Mapped[str] = mapped_column(String(32))
    input: Mapped[dict] = mapped_column(JSON)
    output: Mapped[dict] = mapped_column(JSON)
