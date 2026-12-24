"""Security tests for RLS isolation and transaction context binding (FCD-04 §12, §18.5, §18.6)."""

from uuid import uuid4

import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.organization import (
    Organization,
    OrganizationStatus,
)
from menu_it.database.models.restaurant import (
    Restaurant,
    RestaurantStatus,
)
from menu_it.database.tenant_scope import set_database_tenant_context
from menu_it.database.unit_of_work import TenantUnitOfWork, tenant_transaction
from menu_it.tenancy.context import TenantContext


@pytest.mark.asyncio
async def test_tenant_transaction_context_lifecycle(db_session: AsyncSession):
    """Verify tenant_transaction context manager sets context, commits, and releases cleanly."""
    org = Organization(name="RLS Org", slug="rls-org", status=OrganizationStatus.ACTIVE)
    db_session.add(org)
    await db_session.commit()

    context = TenantContext(
        organization_id=org.id,
        user_id=uuid4(),
        organization_role="owner",
    )

    async with tenant_transaction(db_session, context) as session:
        rest = Restaurant(
            organization_id=org.id,
            name="RLS Bistro",
            slug="rls-bistro",
            status=RestaurantStatus.ACTIVE,
        )
        session.add(rest)

    # Verify committed outside the block
    stmt = select(Restaurant).where(Restaurant.slug == "rls-bistro")
    result = await db_session.execute(stmt)
    assert result.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_tenant_unit_of_work(db_session: AsyncSession):
    """Verify TenantUnitOfWork aenter and aexit behavior."""
    org = Organization(name="UoW Org", slug="uow-org", status=OrganizationStatus.ACTIVE)
    db_session.add(org)
    await db_session.commit()

    context = TenantContext(
        organization_id=org.id,
        user_id=uuid4(),
        organization_role="admin",
    )

    async with TenantUnitOfWork(db_session, context) as uow:
        rest = Restaurant(
            organization_id=org.id,
            name="UoW Bistro",
            slug="uow-bistro",
            status=RestaurantStatus.ACTIVE,
        )
        uow.session.add(rest)

    stmt = select(Restaurant).where(Restaurant.slug == "uow-bistro")
    result = await db_session.execute(stmt)
    assert result.scalar_one_or_none() is not None


@pytest.mark.asyncio
async def test_set_database_tenant_context_postgres_dialect(db_session: AsyncSession):
    """Verify set_database_tenant_context executes transaction-local setting on PostgreSQL."""
    org_id = uuid4()
    context = TenantContext(
        organization_id=org_id,
        user_id=uuid4(),
        organization_role="owner",
    )

    bind = db_session.bind
    if bind and "postgresql" in bind.dialect.name:
        async with db_session.begin():
            await set_database_tenant_context(db_session, context)
            val = await db_session.execute(
                text("SELECT current_setting('app.current_organization_id', true)")
            )
            assert val.scalar() == str(org_id)
        # Transaction committed: transaction-local setting is cleared
        val_after = await db_session.execute(
            text("SELECT current_setting('app.current_organization_id', true)")
        )
        assert val_after.scalar() in (None, "")
    else:
        # On SQLite / fallback engine, set_database_tenant_context safely no-ops without error
        await set_database_tenant_context(db_session, context)


@pytest.mark.asyncio
async def test_postgres_force_rls_blocks_cross_tenant_queries_under_nobypassrls():
    """Verify PostgreSQL FORCE RLS blocks cross-tenant reads/writes for a non-superuser role.

    Executes only when ``DATABASE_RLS_TEST_URL`` points at a migrated PostgreSQL database
    accessed via a ``NOBYPASSRLS NOSUPERUSER`` role (configured in CI database jobs).
    """
    import os

    from sqlalchemy.ext.asyncio import create_async_engine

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
                    VALUES (:oa, 'RLS Victim', :sa, 'ACTIVE'),
                           (:ob, 'RLS Attacker', :sb, 'ACTIVE')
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
                text(
                    """
                    INSERT INTO restaurants (id, organization_id, name, slug, timezone, status)
                    VALUES (:ra, :oa, 'Victim Bistro', :sra, 'UTC', 'ACTIVE'),
                           (:rb, :ob, 'Attacker Bistro', :srb, 'UTC', 'ACTIVE')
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
                            VALUES (:rid, :oa, 'Forged', :slug, 'UTC', 'ACTIVE')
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
