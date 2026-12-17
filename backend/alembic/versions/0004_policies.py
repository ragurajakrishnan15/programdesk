"""Policies: a quote bound by an underwriter.

One row per bound submission (unique submission_id). Portable types only, so the
same script runs on SQLite and Postgres 16.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-16
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "policies",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("policy_number", sa.String(length=20), nullable=False),
        sa.Column("submission_id", sa.String(length=32), nullable=False),
        sa.Column("broker_id", sa.String(length=40), nullable=True),
        sa.Column("premium", sa.Float(), nullable=False),
        sa.Column("premium_source", sa.String(length=12), nullable=False),
        sa.Column("tier", sa.String(length=2), nullable=True),
        sa.Column("effective_date", sa.Date(), nullable=False),
        sa.Column("expiration_date", sa.Date(), nullable=False),
        sa.Column("bound_by", sa.String(length=200), nullable=False),
        sa.Column("rule_version", sa.String(length=32), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("policy_number"),
    )
    op.create_index(op.f("ix_policies_submission_id"), "policies", ["submission_id"], unique=True)
    op.create_index(op.f("ix_policies_broker_id"), "policies", ["broker_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_policies_broker_id"), table_name="policies")
    op.drop_index(op.f("ix_policies_submission_id"), table_name="policies")
    op.drop_table("policies")
