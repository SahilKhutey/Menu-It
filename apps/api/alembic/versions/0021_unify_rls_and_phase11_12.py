"""Unify PostgreSQL RLS GUC name to app.current_organization_id and cover Phase 11/12 tables.

Revision ID: 0021_unify_rls_phase11_12
Revises: 0020_phase12_analytics_admin_integrations
Create Date: 2026-12-17
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0021_unify_rls_phase11_12"
down_revision: str | None = "0020_phase12_analytics_admin_integrations"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_PHASE11_12_TENANT_TABLES: tuple[str, ...] = (
    "customer_profiles",
    "customer_addresses",
    "customer_favorites",
    "product_reviews",
    "review_replies",
    "loyalty_programs",
    "loyalty_accounts",
    "loyalty_transactions",
    "promotions",
    "promotion_redemptions",
    "support_tickets",
    "support_ticket_messages",
    "notification_preferences",
    "fact_sales",
    "fact_product_sales",
    "tenant_usage_records",
    "tenant_integrations",
    "integration_sync_jobs",
    "webhook_endpoints",
    "webhook_deliveries",
    "report_export_jobs",
)


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    # 1. Rewrite any policies from migrations 0012-0018 referencing legacy app.organization_id
    op.execute(
        sa.text(
            """
            DO $$
            DECLARE
                rec RECORD;
                new_qual TEXT;
                new_check TEXT;
                stmt TEXT;
            BEGIN
                FOR rec IN
                    SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
                    FROM pg_policies
                    WHERE schemaname = current_schema()
                      AND (
                        COALESCE(qual, '') LIKE '%app.organization_id%'
                        OR COALESCE(with_check, '') LIKE '%app.organization_id%'
                      )
                LOOP
                    new_qual := replace(rec.qual, 'app.organization_id', 'app.current_organization_id');
                    new_check := replace(rec.with_check, 'app.organization_id', 'app.current_organization_id');
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', rec.policyname, rec.schemaname, rec.tablename);
                    stmt := format('CREATE POLICY %I ON %I.%I FOR %s', rec.policyname, rec.schemaname, rec.tablename, rec.cmd);
                    IF new_qual IS NOT NULL THEN
                        stmt := stmt || format(' USING (%s)', new_qual);
                    END IF;
                    IF new_check IS NOT NULL THEN
                        stmt := stmt || format(' WITH CHECK (%s)', new_check);
                    END IF;
                    EXECUTE stmt;
                END LOOP;
            END $$;
            """
        )
    )

    # 2. Enable tenant-scoped FORCE RLS on Phase 11 & 12 tables with organization_id
    for tbl in _PHASE11_12_TENANT_TABLES:
        op.execute(
            sa.text(
                f"""
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1 FROM information_schema.columns
                        WHERE table_schema = current_schema()
                          AND table_name = '{tbl}'
                          AND column_name = 'organization_id'
                    ) THEN
                        EXECUTE 'ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY';
                        EXECUTE 'ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY';
                        EXECUTE 'DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl}';
                        EXECUTE 'CREATE POLICY tenant_isolation_{tbl} ON {tbl}
                            USING (organization_id = NULLIF(current_setting(''app.current_organization_id'', true), '''')::uuid)
                            WITH CHECK (organization_id = NULLIF(current_setting(''app.current_organization_id'', true), '''')::uuid)';
                    END IF;
                END $$;
                """
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    for tbl in _PHASE11_12_TENANT_TABLES:
        op.execute(sa.text(f"DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl}"))
        op.execute(sa.text(f"ALTER TABLE IF EXISTS {tbl} NO FORCE ROW LEVEL SECURITY"))
        op.execute(sa.text(f"ALTER TABLE IF EXISTS {tbl} DISABLE ROW LEVEL SECURITY"))
