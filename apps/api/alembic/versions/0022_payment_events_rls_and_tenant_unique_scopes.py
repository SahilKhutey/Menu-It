"""Add payment_events nullable-org FORCE RLS and tenant-scope Phase 11/12 unique constraints.

Revision ID: 0022_payment_events_rls_uq
Revises: 0021_unify_rls_phase11_12
Create Date: 2026-12-24
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0022_payment_events_rls_uq"
down_revision: str | None = "0021_unify_rls_phase11_12"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TENANT_SCOPED_UNIQUES: tuple[tuple[str, str, str], ...] = (
    ("loyalty_transactions", "uq_loyalty_tx_idempotency", "idempotency_key"),
    ("tenant_usage_records", "uq_tenant_usage_dedup", "dedup_key"),
    ("integration_sync_jobs", "uq_integration_sync_idempotency", "idempotency_key"),
)


def upgrade() -> None:
    # 1. Tenant-scope global uniqueness constraints so Org A cannot collide with or probe Org B.
    for table_name, constraint_name, key_col in _TENANT_SCOPED_UNIQUES:
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.drop_constraint(constraint_name, type_="unique")
            batch_op.create_unique_constraint(constraint_name, ["organization_id", key_col])

    # 2. Enable nullable-organization FORCE RLS on payment_events (PostgreSQL only).
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute(
        sa.text(
            """
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'payment_events'
                      AND column_name = 'organization_id'
                ) THEN
                    EXECUTE 'ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY';
                    EXECUTE 'ALTER TABLE payment_events FORCE ROW LEVEL SECURITY';
                    EXECUTE 'DROP POLICY IF EXISTS '
                        || 'tenant_isolation_payment_events ON payment_events';
                    EXECUTE 'CREATE POLICY tenant_isolation_payment_events ON payment_events
                        USING (
                            organization_id = NULLIF(
                                current_setting(''app.current_organization_id'', true), ''''
                            )::uuid
                            OR (
                                organization_id IS NULL
                                AND NULLIF(
                                    current_setting(''app.current_organization_id'', true), ''''
                                ) IS NULL
                            )
                        )
                        WITH CHECK (
                            organization_id = NULLIF(
                                current_setting(''app.current_organization_id'', true), ''''
                            )::uuid
                            OR (
                                organization_id IS NULL
                                AND NULLIF(
                                    current_setting(''app.current_organization_id'', true), ''''
                                ) IS NULL
                            )
                        )';
                END IF;
            END $$;
            """
        )
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(
            sa.text("DROP POLICY IF EXISTS tenant_isolation_payment_events ON payment_events")
        )
        op.execute(sa.text("ALTER TABLE IF EXISTS payment_events NO FORCE ROW LEVEL SECURITY"))
        op.execute(sa.text("ALTER TABLE IF EXISTS payment_events DISABLE ROW LEVEL SECURITY"))

    for table_name, constraint_name, key_col in reversed(_TENANT_SCOPED_UNIQUES):
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.drop_constraint(constraint_name, type_="unique")
            batch_op.create_unique_constraint(constraint_name, [key_col])
