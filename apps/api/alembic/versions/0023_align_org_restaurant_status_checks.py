"""Widen organizations.status & restaurants.status and align PostgreSQL CHECK constraints with ORM.

Revision ID: 0023_align_org_rest_status
Revises: 0022_payment_events_rls_uq
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0023_align_org_rest_status"
down_revision: str | None = "0022_payment_events_rls_uq"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    # 0001 created native_enum=False columns sized to the longest initial value
    # (VARCHAR(9) for organizations.status, VARCHAR(8) for restaurants.status),
    # with CHECK constraints missing later ORM values ('provisioning', 'offboarding',
    # 'deactivated' on organizations; 'suspended', 'archived' on restaurants).
    op.execute(
        sa.text(
            """
            DO $$
            DECLARE
                con RECORD;
            BEGIN
                FOR con IN
                    SELECT c.conname
                    FROM pg_constraint c
                    JOIN pg_class t ON t.oid = c.conrelid
                    JOIN pg_namespace n ON n.oid = t.relnamespace
                    WHERE n.nspname = current_schema()
                      AND t.relname = 'organizations'
                      AND c.contype = 'c'
                      AND pg_get_constraintdef(c.oid) LIKE '%status%'
                LOOP
                    EXECUTE format(
                        'ALTER TABLE organizations DROP CONSTRAINT IF EXISTS %I', con.conname
                    );
                END LOOP;

                ALTER TABLE organizations
                    ALTER COLUMN status TYPE VARCHAR(32);
                ALTER TABLE organizations
                    ADD CONSTRAINT ck_organizations_status
                    CHECK (status IN (
                        'provisioning', 'active', 'suspended',
                        'offboarding', 'deactivated', 'inactive'
                    ));

                FOR con IN
                    SELECT c.conname
                    FROM pg_constraint c
                    JOIN pg_class t ON t.oid = c.conrelid
                    JOIN pg_namespace n ON n.oid = t.relnamespace
                    WHERE n.nspname = current_schema()
                      AND t.relname = 'restaurants'
                      AND c.contype = 'c'
                      AND pg_get_constraintdef(c.oid) LIKE '%status%'
                LOOP
                    EXECUTE format(
                        'ALTER TABLE restaurants DROP CONSTRAINT IF EXISTS %I', con.conname
                    );
                END LOOP;

                ALTER TABLE restaurants
                    ALTER COLUMN status TYPE VARCHAR(32);
                ALTER TABLE restaurants
                    ADD CONSTRAINT ck_restaurants_status
                    CHECK (status IN (
                        'active', 'inactive', 'suspended', 'archived', 'closed'
                    ));
            END $$;
            """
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
            "ALTER TABLE organizations ADD CONSTRAINT tenant_status "
            "CHECK (status IN ('active', 'suspended', 'inactive'))"
        )
    )
    op.execute(sa.text("ALTER TABLE organizations ALTER COLUMN status TYPE VARCHAR(9)"))
    op.execute(sa.text("ALTER TABLE restaurants DROP CONSTRAINT IF EXISTS ck_restaurants_status"))
    op.execute(
        sa.text(
            "ALTER TABLE restaurants ADD CONSTRAINT restaurant_status "
            "CHECK (status IN ('active', 'inactive', 'closed'))"
        )
    )
    op.execute(sa.text("ALTER TABLE restaurants ALTER COLUMN status TYPE VARCHAR(8)"))
