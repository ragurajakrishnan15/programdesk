"""Underwriter referral resolutions.

One row per referred submission, written when an underwriter approves (with their
premium) or declines it. The submission's own rating is never edited. Portable
types only, so the same script runs on SQLite and Postgres 16.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-16
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "referral_resolutions",
        sa.Column("id", sa.String(length=32), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("submission_id", sa.String(length=32), nullable=False),
        sa.Column("broker_id", sa.String(length=40), nullable=True),
        sa.Column("decision", sa.String(length=10), nullable=False),
        sa.Column("premium", sa.Float(), nullable=True),
        sa.Column("reason", sa.String(length=500), nullable=False),
        sa.Column("decided_by", sa.String(length=200), nullable=False),
        sa.Column("rule_version", sa.String(length=32), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_referral_resolutions_submission_id"), "referral_resolutions",
                    ["submission_id"], unique=True)
    op.create_index(op.f("ix_referral_resolutions_broker_id"), "referral_resolutions",
                    ["broker_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_referral_resolutions_broker_id"), table_name="referral_resolutions")
    op.drop_index(op.f("ix_referral_resolutions_submission_id"), table_name="referral_resolutions")
    op.drop_table("referral_resolutions")
