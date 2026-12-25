"""Live PostgreSQL kernel FORCE RLS isolation test (runs against Alembic-migrated DB).

Kept in its own module WITHOUT ``db_session`` / ``test_engine`` fixtures so conftest.py never
drops/recreates Alembic-managed tables and RLS policies before executing.
"""

from __future__ import annotations

import os
from uuid import uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine


@pytest.mark.asyncio
async def test_postgres_force_rls_blocks_cross_tenant_queries_under_nobypassrls() -> None:
    """Verify PostgreSQL FORCE RLS blocks cross-tenant reads/writes for a NOBYPASSRLS role."""
    rls_url = os.environ.get("DATABASE_RLS_TEST_URL")
    admin_url = os.environ.get("DATABASE_TEST_URL") or os.environ.get("DATABASE_URL")
    if not rls_url or not admin_url or "postgresql" not in rls_url:
        pytest.skip("DATABASE_RLS_TEST_URL (non-superuser PostgreSQL) not configured.")

    org_a = uuid4()
    org_b = uuid4()
    rest_a = uuid4()
    rest_b = uuid4()

    admin_engine = create_async_engine(admin_url)
    app_engine = create_async_engine(rls_url)
    try:
        async with admin_engine.begin() as conn:
            # Verify no active tenant policy references deprecated app.organization_id
            stale = await conn.execute(
                text(
                    """
                    SELECT tablename, policyname
                    FROM pg_policies
                    WHERE schemaname = current_schema()
                      AND (
                        COALESCE(qual, '') LIKE '%app.organization_id%'
                        OR COALESCE(with_check, '') LIKE '%app.organization_id%'
                      )
                    """
                )
            )
            assert stale.fetchall() == [], "Found RLS policies still using app.organization_id"

            # Verify FORCE ROW LEVEL SECURITY is active on core tenant & Phase 11/12/payment tables
            required_tables = (
                "organizations",
                "restaurants",
                "menus",
                "reviews",
                "tenant_usage_records",
                "integration_sync_jobs",
                "webhook_endpoints",
                "payment_events",
            )
            for tbl in required_tables:
                row = (
                    await conn.execute(
                        text(
                            """
                            SELECT c.relrowsecurity, c.relforcerowsecurity
                            FROM pg_class c
                            JOIN pg_namespace n ON n.oid = c.relnamespace
                            WHERE n.nspname = current_schema() AND c.relname = :tbl
                            """
                        ),
                        {"tbl": tbl},
                    )
                ).first()
                assert row is not None, f"Expected table {tbl} to exist"
                assert row[0] and row[1], f"Table {tbl} must have ENABLE + FORCE RLS"

            await conn.execute(
                text(
                    """
                    INSERT INTO organizations (id, name, slug, status)
                    VALUES (:oa, 'RLS Victim', :sa, 'provisioning'),
                           (:ob, 'RLS Attacker', :sb, 'active')
                    """
                ),
                {
                    "oa": org_a,
                    "sa": f"rls-victim-{org_a.hex[:8]}",
                    "ob": org_b,
                    "sb": f"rls-attacker-{org_b.hex[:8]}",
                },
            )
            await conn.execute(
                text("UPDATE organizations SET status = 'active' WHERE id = :oa"),
                {"oa": org_a},
            )
            await conn.execute(
                text(
                    """
                    INSERT INTO restaurants (id, organization_id, name, slug, timezone, status)
                    VALUES (:ra, :oa, 'Victim Bistro', :sra, 'UTC', 'suspended'),
                           (:rb, :ob, 'Attacker Bistro', :srb, 'UTC', 'archived')
                    """
                ),
                {
                    "ra": rest_a,
                    "oa": org_a,
                    "sra": f"victim-{rest_a.hex[:8]}",
                    "rb": rest_b,
                    "ob": org_b,
                    "srb": f"attacker-{rest_b.hex[:8]}",
                },
            )
            await conn.execute(
                text("UPDATE restaurants SET status = 'active' WHERE id IN (:ra, :rb)"),
                {"ra": rest_a, "rb": rest_b},
            )

        async with app_engine.begin() as conn:
            # Unset context must fail closed (0 rows visible on restaurants)
            no_ctx = (
                await conn.execute(
                    text("SELECT id FROM restaurants WHERE id IN (:ra, :rb)"),
                    {"ra": rest_a, "rb": rest_b},
                )
            ).fetchall()
            assert no_ctx == []

            # Tenant B context sees only Tenant B and cannot mutate Tenant A
            await conn.execute(
                text("SELECT set_config('app.current_organization_id', :oid, true)"),
                {"oid": str(org_b)},
            )
            visible = {
                row[0]
                for row in (
                    await conn.execute(
                        text("SELECT id FROM restaurants WHERE id IN (:ra, :rb)"),
                        {"ra": rest_a, "rb": rest_b},
                    )
                ).fetchall()
            }
            assert visible == {rest_b}

            updated = await conn.execute(
                text("UPDATE restaurants SET name = 'Hijacked' WHERE id = :ra"),
                {"ra": rest_a},
            )
            assert updated.rowcount == 0

            deleted = await conn.execute(
                text("DELETE FROM restaurants WHERE id = :ra"),
                {"ra": rest_a},
            )
            assert deleted.rowcount == 0

            with pytest.raises(Exception):  # noqa: B017 — PostgreSQL RLS WITH CHECK raises InsufficientPrivilege
                async with conn.begin_nested():
                    await conn.execute(
                        text(
                            """
                            INSERT INTO restaurants
                                (id, organization_id, name, slug, timezone, status)
                            VALUES (:rid, :oa, 'Forged', :slug, 'UTC', 'active')
                            """
                        ),
                        {"rid": uuid4(), "oa": org_a, "slug": f"forged-{uuid4().hex[:8]}"},
                    )
    finally:
        async with admin_engine.begin() as conn:
            await conn.execute(
                text("DELETE FROM restaurants WHERE id IN (:ra, :rb)"),
                {"ra": rest_a, "rb": rest_b},
            )
            await conn.execute(
                text("DELETE FROM organizations WHERE id IN (:oa, :ob)"),
                {"oa": org_a, "ob": org_b},
            )
        await app_engine.dispose()
        await admin_engine.dispose()
