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
    "reviews",
    "rating_aggregates",
    "customer_engagement_daily",
    "customer_favorites",
    "loyalty_programs",
    "loyalty_accounts",
    "loyalty_transactions",
    "promotions",
    "promotion_redemptions",
    "support_tickets",
    "fact_orders",
    "fact_sales",
    "fact_product_sales",
    "fact_customer_activity",
    "customer_cohort_aggregates",
    "tenant_usage_records",
    "tenant_integrations",
    "integration_sync_jobs",
    "webhook_endpoints",
    "webhook_deliveries",
)

# Tables whose organization_id may be NULL for global/platform records.
_PHASE11_12_NULLABLE_ORG_TABLES: tuple[str, ...] = (
    "customer_consents",
    "report_export_jobs",
    "compliance_data_requests",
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
                roles_sql TEXT;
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
                    SELECT string_agg(CASE WHEN r = 'public' THEN 'PUBLIC' ELSE quote_ident(r) END, ', ')
                    INTO roles_sql
                    FROM unnest(rec.roles) AS r;
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', rec.policyname, rec.schemaname, rec.tablename);
                    stmt := format('CREATE POLICY %I ON %I.%I FOR %s', rec.policyname, rec.schemaname, rec.tablename, rec.cmd);
                    IF roles_sql IS NOT NULL THEN
                        stmt := stmt || format(' TO %s', roles_sql);
                    END IF;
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

    # 2. Enable tenant-scoped FORCE RLS on Phase 11 & 12 tables with non-null organization_id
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

    # 3. Nullable organization_id tables: tenant callers see only their org;
    #    global/NULL rows are accessible only when no tenant context is set.
    for tbl in _PHASE11_12_NULLABLE_ORG_TABLES:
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
                            USING (
                                organization_id = NULLIF(current_setting(''app.current_organization_id'', true), '''')::uuid
                                OR (
                                    organization_id IS NULL
                                    AND NULLIF(current_setting(''app.current_organization_id'', true), '''') IS NULL
                                )
                            )
                            WITH CHECK (
                                organization_id = NULLIF(current_setting(''app.current_organization_id'', true), '''')::uuid
                                OR (
                                    organization_id IS NULL
                                    AND NULLIF(current_setting(''app.current_organization_id'', true), '''') IS NULL
                                )
                            )';
                    END IF;
                END $$;
                """
            )
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    for tbl in (*_PHASE11_12_TENANT_TABLES, *_PHASE11_12_NULLABLE_ORG_TABLES):
        op.execute(sa.text(f"DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl}"))
        op.execute(sa.text(f"ALTER TABLE IF EXISTS {tbl} NO FORCE ROW LEVEL SECURITY"))
        op.execute(sa.text(f"ALTER TABLE IF EXISTS {tbl} DISABLE ROW LEVEL SECURITY"))

    # Restore app.organization_id on policies originally created by migrations 0012-0018
    op.execute(
        sa.text(
            """
            DO $$
            DECLARE
                rec RECORD;
                old_qual TEXT;
                old_check TEXT;
                roles_sql TEXT;
                stmt TEXT;
            BEGIN
                FOR rec IN
                    SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
                    FROM pg_policies
                    WHERE schemaname = current_schema()
                      AND policyname LIKE 'tenant_isolation_%'
                      AND (
                        COALESCE(qual, '') LIKE '%app.current_organization_id%'
                        OR COALESCE(with_check, '') LIKE '%app.current_organization_id%'
                      )
                LOOP
                    old_qual := replace(rec.qual, 'app.current_organization_id', 'app.organization_id');
                    old_check := replace(rec.with_check, 'app.current_organization_id', 'app.organization_id');
                    SELECT string_agg(CASE WHEN r = 'public' THEN 'PUBLIC' ELSE quote_ident(r) END, ', ')
                    INTO roles_sql
                    FROM unnest(rec.roles) AS r;
                    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', rec.policyname, rec.schemaname, rec.tablename);
                    stmt := format('CREATE POLICY %I ON %I.%I FOR %s', rec.policyname, rec.schemaname, rec.tablename, rec.cmd);
                    IF roles_sql IS NOT NULL THEN
                        stmt := stmt || format(' TO %s', roles_sql);
                    END IF;
                    IF old_qual IS NOT NULL THEN
                        stmt := stmt || format(' USING (%s)', old_qual);
                    END IF;
                    IF old_check IS NOT NULL THEN
                        stmt := stmt || format(' WITH CHECK (%s)', old_check);
                    END IF;
                    EXECUTE stmt;
                END LOOP;
            END $$;
            """
        )
    )
