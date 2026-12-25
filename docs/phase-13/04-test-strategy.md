# Phase 13 — Production Test Strategy (`P13-00`)

## 1. Verified Baseline Commands
- **Backend Unit Suite**: `python -m pytest apps/api/tests/unit/test_phase03_services.py ... test_phase10_kitchen.py apps/api/tests/unit/authentication apps/api/tests/unit/authorization/test_role_policies.py apps/api/tests/unit/credentials apps/api/tests/unit/identity -q` (`72 passed`).
- **Backend Lint**: `python -m ruff check apps/api/src apps/api/tests` (currently 44 pre-existing errors to resolve).
- **Frontend Checks**: `pnpm --filter @menu-it/web typecheck`, `pnpm --filter @menu-it/web lint`, `pnpm format:check`, `pnpm --filter @menu-it/web test`, `pnpm --filter @menu-it/web build`.

## 2. Production Gate Execution Plan
1. **G0 (Audit)**: Completed via `P13-00`.
2. **G1–G2 (Integration & Functional QA)**: Implement remaining Phase 11/12 modules, resolve `ruff` errors, verify PostgreSQL migrations `0001`–head, and run cross-phase E2E workflows (QR Dine-in, Takeaway, Onboarding, Subscription, Failure Recovery).
3. **G3 (Security)**: Run `pip-audit`, `bandit`, `gitleaks`, and tenant-isolation / webhook SSRF / RBAC boundary tests.
4. **G4–G5 (Performance & Compatibility)**: Run `k6` load tests, Playwright browser matrix, mobile viewport checks, and WCAG 2.2 AA accessibility checks.
5. **G6–G9 (Infra, DR, UAT, Launch)**: Verify CI/CD, staging deployment, `pg_restore` drill, monitoring alerts, pilot UAT, and production smoke tests.
