# P13-09-07 Staging Deployment

`.github/workflows/deploy-staging.yml` deploys automatically after `Build & Publish Container Artifacts` succeeds on `main` (or manually via `workflow_dispatch`):
1. Validates 40-char commit SHA and required secrets (`STAGING_DEPLOY_HOST`, `STAGING_DEPLOY_USER`, `STAGING_SSH_KEY`, `STAGING_KNOWN_HOSTS`, `STAGING_API_URL`).
2. Configures pinned `~/.ssh/known_hosts` (no `StrictHostKeyChecking=accept-new`).
3. Runs `infrastructure/scripts/deploy.sh` on `/opt/menu-it-staging`: pre-deploy backup -> `compose pull` -> `alembic upgrade head` -> `compose up -d --remove-orphans` -> `smoke.sh` -> updates `current-release` / `previous-release`.
4. Executes `python tests/deployment/smoke.py` against `STAGING_API_URL`.
