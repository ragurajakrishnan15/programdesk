"""Initial schema: submissions, claims, audit_events.

Matches app/models.py as of rule version 2026.12.1, i.e. exactly what
Base.metadata.create_all produced before migrations were introduced.
Uses only portable types (String, Float, Integer, DateTime(timezone=True), JSON)
so the same script runs on SQLite and Postgres 16.

Revision ID: 0001
Revises:
Create Date: 2026-12-16
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "submissions",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("business_name", sa.String(length=200), nullable=False),
        sa.Column("state", sa.String(length=2), nullable=False),
        sa.Column("business_class", sa.String(length=40), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("decision", sa.String(length=10), nullable=False),
        sa.Column("premium", sa.Float(), nullable=True),
        sa.Column("tier", sa.String(length=2), nullable=True),
        sa.Column("risk_score", sa.Integer(), nullable=True),
        sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("rule_version", sa.String(length=32), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_submissions_decision"), "submissions", ["decision"], unique=False)

    op.create_table(
        "claims",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submission_id", sa.String(length=32), nullable=True),
        sa.Column("loss_type", sa.String(length=40), nullable=False),
        sa.Column("reported_amount", sa.Float(), nullable=False),
        sa.Column("priority", sa.String(length=4), nullable=False),
        sa.Column("route", sa.String(length=40), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("result", sa.JSON(), nullable=False),
        sa.Column("rule_version", sa.String(length=32), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_claims_priority"), "claims", ["priority"], unique=False)
    op.create_index(op.f("ix_claims_submission_id"), "claims", ["submission_id"], unique=False)

    op.create_table(
        "audit_events",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("entity_type", sa.String(length=20), nullable=False),
        sa.Column("entity_id", sa.String(length=32), nullable=False),
        sa.Column("action", sa.String(length=40), nullable=False),
        sa.Column("rule_version", sa.String(length=32), nullable=False),
        sa.Column("input", sa.JSON(), nullable=False),
        sa.Column("output", sa.JSON(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_audit_events_entity_id"), "audit_events", ["entity_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_audit_events_entity_id"), table_name="audit_events")
    op.drop_table("audit_events")
    op.drop_index(op.f("ix_claims_submission_id"), table_name="claims")
    op.drop_index(op.f("ix_claims_priority"), table_name="claims")
    op.drop_table("claims")
    op.drop_index(op.f("ix_submissions_decision"), table_name="submissions")
    op.drop_table("submissions")
