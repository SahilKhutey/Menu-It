# P13-03-12 — QA Acceptance & Regression Report

## Verified Test Execution Summary (`develop`)
- **Backend Unit & Phase 13 E2E**: `78 passed` (`test_phase03_services.py` – `test_phase13_production_readiness.py`, `authentication`, `authorization/test_role_policies.py`, `credentials`, `identity`).
- **Backend API, Security & Contract**: `52 passed` (`apps/api/tests/api`, `security`, `contract`).
- **Backend Integration**: `117 passed` (`apps/api/tests/integration -m "not slow"`).
- **Total Observed Backend Passes**: **247 passed** (`ruff check` `0` errors; `bandit -r apps/api/src -ll -i` `0` medium/high issues).
- **Frontend & Workspace (`pnpm validate`)**: **32 passed** (`@menu-it/ui`: 4, `@menu-it/admin`: 1, `@menu-it/web`: 27), `prettier --check .`, `next lint`, `tsc --noEmit` (6 packages), and production `next build` (`@menu-it/admin` 7/7, `@menu-it/web` 39/39) all passed.
- **Deployment Smoke Probe**: `python tests/deployment/smoke.py --in-process` **PASSED**.

## Remaining Live-Environment QA Gates
- Live Playwright browser execution against running `api` + `web` + `admin` + PostgreSQL (`tests/e2e/customer/menu-order.spec.ts`).
- Non-owner PostgreSQL RLS verification (`apps/api/tests/security/test_rls_isolation.py` against live PostgreSQL).
- `next >= 15.5.29` / `postcss >= 8.5.23` dependency upgrade for `pnpm audit --prod`.
