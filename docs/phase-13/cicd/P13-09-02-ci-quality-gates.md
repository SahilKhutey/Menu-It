# P13-09-02 CI Quality Gates

`CI Quality Orchestrator` (`.github/workflows/ci.yml`) separates validation into distinct visible jobs:
- `repository-validation`: `pnpm format:check`
- `backend-quality`: Python 3.12, `ruff format --check`, `ruff check`, `pytest tests/unit tests/security`
- `frontend-quality`: `pnpm install --frozen-lockfile`, `pnpm -r lint`, `pnpm -r typecheck`, `pnpm test`, `pnpm --filter @menu-it/web build`, `pnpm --filter @menu-it/admin build`
- `database-integration`: PostgreSQL 16 service, `alembic heads`, `alembic upgrade head`, integration tests
- `security-scan`: `pnpm audit --prod --audit-level high` (fail-closed, no `|| true`)
- `ci-summary`: blocks merge if any required gate fails.
