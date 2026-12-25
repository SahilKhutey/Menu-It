# P13-05-00 — Database Architecture Inventory

- **Authoritative Runtime & ORM**: `apps/api/src/menu_it/database/` (`Base`, `engine.py`, `session.py`, `models/__init__.py` exporting all Phase 01–12 models).
- **Authoritative Alembic History**: `apps/api/alembic/versions/` (`0001` through `0020_phase12_analytics_admin_integrations.py`, single linear head verified via `alembic heads`).
- **Legacy Schema (`backend/migrations/`)**: Deprecated; excluded from active CI and Compose.
- **Engine & Pool (`apps/api/src/menu_it/database/engine.py`)**: `create_async_engine` with `pool_pre_ping=True`, `pool_size=settings.database_pool_size`, `max_overflow=settings.database_max_overflow`, `AsyncSessionFactory` (`expire_on_commit=False`, `autoflush=False`).
- **Tenant Isolation & RLS**: Composite tenant FKs (`organization_id`, `restaurant_id`, `branch_id`) and PostgreSQL `ENABLE ROW LEVEL SECURITY` policies across core tenant tables (`0002`–`0018`), verified by `apps/api/tests/security/test_rls_isolation.py`.
