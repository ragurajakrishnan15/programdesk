"""Per-broker data scoping: broker_id on submissions, claims and audit_events.

Nullable: rows written before scoping (or by program-wide staff without a
broker) have no broker and are visible only to program-wide callers.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-16
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = ("submissions", "claims", "audit_events")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("broker_id", sa.String(length=40), nullable=True))
        op.create_index(op.f(f"ix_{table}_broker_id"), table, ["broker_id"], unique=False)


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_index(op.f(f"ix_{table}_broker_id"), table_name=table)
        # batch mode so SQLite can drop the column too
        with op.batch_alter_table(table) as batch_op:
            batch_op.drop_column("broker_id")
