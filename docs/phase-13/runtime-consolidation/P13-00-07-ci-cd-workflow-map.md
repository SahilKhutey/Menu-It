# P13-00-07 — CI/CD Workflow Map

| Workflow (`.github/workflows/*`) | Trigger | Purpose & Status |
| :--- | :--- | :--- |
| `ci.yml`, `backend-tests.yml`, `frontend-tests.yml`, `database-tests.yml` | PR / Push | Active quality gates for `apps/api`, `apps/web`, `apps/admin`, and PostgreSQL migrations. |
| `security.yml` | PR / Push / Weekly | Fail-closed `bandit -r apps/api/src -ll -i`, `pip-audit`, and `pnpm audit --prod` (`|| true` removed). |
| `build-images.yml` | Push / PR / Tag | Builds `apps/api`, `apps/web`, `apps/admin` and pushes SHA-tagged images to `ghcr.io` on non-PR builds. |
| `deploy-staging.yml` | Manual dispatch | Validates `STAGING_*` secrets, runs `alembic upgrade head`, deploys via SSH Compose, runs `tests/deployment/smoke.py`. |
| `deploy-production.yml` | Manual dispatch | Validates `YES_DEPLOY_PROD`, 40-char SHA, `PROD_*` secrets, runs migrations, SSH rollout, and `tests/deployment/smoke.py`. |
| `e2e.yml`, `release.yml` | PR / Release | Playwright E2E and release tagging workflows. |
