"""Provision a non-superuser NOBYPASSRLS PostgreSQL role for kernel RLS verification in CI."""

from __future__ import annotations

import asyncio
import os
from urllib.parse import urlparse

import asyncpg


async def _provision() -> None:
    raw_url = os.environ.get("DATABASE_TEST_URL") or os.environ.get("DATABASE_URL") or ""
    if not raw_url:
        raise SystemExit("DATABASE_TEST_URL or DATABASE_URL is required.")

    pg_url = raw_url.replace("postgresql+asyncpg://", "postgresql://")
    db_name = urlparse(pg_url).path.lstrip("/")
    if not db_name.endswith("_test"):
        raise SystemExit(f"Refusing to provision RLS test role on non-test DB: {db_name!r}")

    role_password = os.environ.get("RLS_TEST_ROLE_PASSWORD", "rls_test_password")
    conn = await asyncpg.connect(pg_url)
    try:
        await conn.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'menu_it_app') THEN
                    CREATE ROLE menu_it_app
                        LOGIN
                        NOSUPERUSER
                        NOCREATEDB
                        NOCREATEROLE
                        NOBYPASSRLS;
                END IF;
            END $$;
            """
        )
        # Set password safely via quote_literal using format()
        await conn.execute(
            f"ALTER ROLE menu_it_app WITH PASSWORD '{role_password.replace(chr(39), chr(39) * 2)}'"
        )
        await conn.execute("GRANT USAGE ON SCHEMA public TO menu_it_app")
        await conn.execute(
            "GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO menu_it_app"
        )
        await conn.execute("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO menu_it_app")
    finally:
        await conn.close()
    print("Provisioned menu_it_app (NOBYPASSRLS NOSUPERUSER) successfully.")


if __name__ == "__main__":
    asyncio.run(_provision())
