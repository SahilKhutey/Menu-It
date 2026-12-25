"""Use case-insensitive CHECK constraints on organizations.status and restaurants.status.

SQLAlchemy native_enum=False columns bind StrEnum member names ('PROVISIONING', 'ACTIVE',
'SUSPENDED', 'ARCHIVED'), whereas historical migrations used lowercase server_defaults ('active').

Revision ID: 0024_ci_org_rest_status_ck
Revises: 0023_align_org_rest_status
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0024_ci_org_rest_status_ck"
down_revision: str | None = "0023_align_org_rest_status"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        sa.text("ALTER TABLE organizations DROP CONSTRAINT IF EXISTS ck_organizations_status")
    )
    op.execute(
        sa.text(
            "ALTER TABLE organizations ADD CONSTRAINT ck_organizations_status "
            "CHECK (LOWER(status) IN ("
            "'provisioning', 'active', 'suspended', 'offboarding', 'deactivated', 'inactive'"
            "))"
        )
    )
    op.execute(sa.text("ALTER TABLE restaurants DROP CONSTRAINT IF EXISTS ck_restaurants_status"))
    op.execute(
        sa.text(
            "ALTER TABLE restaurants ADD CONSTRAINT ck_restaurants_status "
            "CHECK (LOWER(status) IN ('active', 'inactive', 'suspended', 'archived', 'closed'))"
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        sa.text("ALTER TABLE organizations DROP CONSTRAINT IF EXISTS ck_organizations_status")
    )
    op.execute(
        sa.text(
            "ALTER TABLE organizations ADD CONSTRAINT ck_organizations_status "
            "CHECK (status IN ("
            "'provisioning', 'active', 'suspended', 'offboarding', 'deactivated', 'inactive'"
            "))"
        )
    )
    op.execute(sa.text("ALTER TABLE restaurants DROP CONSTRAINT IF EXISTS ck_restaurants_status"))
    op.execute(
        sa.text(
            "ALTER TABLE restaurants ADD CONSTRAINT ck_restaurants_status "
            "CHECK (status IN ('active', 'inactive', 'suspended', 'archived', 'closed'))"
        )
    )
