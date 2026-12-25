# P13-03-00 — QA Strategy & Test Architecture

- **Test Pyramid**: Fast unit & domain tests (`apps/api/tests/unit/`), HTTP/DB/security integration suites (`apps/api/tests/api/`, `security/`, `contract/`, `integration/`), frontend component/unit suites (`packages/ui`, `apps/web`, `apps/admin`), and Playwright E2E specs (`tests/e2e/`).
- **CI Automation**: `.github/workflows/p13-functional-qa.yml` executes backend `ruff` + `pytest` and frontend `pnpm validate` on PRs to `main` and `develop`.
- **Environments**: Local SQLite/in-memory for rapid unit verification; PostgreSQL + Redis (`compose.p13.local.yaml` / CI services) for live migrations and RLS role checks.
