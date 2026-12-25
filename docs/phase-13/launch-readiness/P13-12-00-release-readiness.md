# P13-12-00 Release Readiness Audit

- **Branch / Baseline SHA**: `develop` (`98b778d3e74d5bca695e54049abba645d7718655`)
- **Active Runtime Routers (`apps/api/src/menu_it/api/v1/router.py`)**: `health`, `metrics`, `system`, `database_health`, `files`, `notifications`, `internal_jobs`, `auth`, `identity`, `sessions`, `security`, `roles`, `organizations`, `organization_extras`, `business_context`, `restaurants`, `branches`, `restaurant_configuration`, `restaurant_studio`, `menus`, `publishing`, `table_operations`, `ordering`, `payments`, `billing`, `kitchen`, `customer_experience`, `analytics_admin`.
- **Alembic Migration Head**: `0020_phase12_analytics_admin_integrations (head)`

| Check | Evidence | Status |
|---|---|---|
| Active API starts | `tests/deployment/smoke.py --in-process` | Passed (in-process) |
| Web application builds/tests | `pnpm --filter @menu-it/web build` & Vitest | Passed |
| Admin application builds/tests | `pnpm --filter @menu-it/admin build` & Vitest | Passed |
| Database migrations | `alembic heads` single head `0020` | Verified |
| Authentication & tenant isolation | `apps/api/tests/security/` + `test_tenant_isolation.py` | Passed |
| Security scans | `bandit`, `pnpm audit --prod` | Passed |
| Live staging/production host, backups, DR drill | Pending provisioned Linux host & off-site storage | Pending |
