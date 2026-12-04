# P13-12-11 Go-Live Runbook

1. Run `infrastructure/scripts/pre-deploy-check.ps1` locally to verify clean working tree and release branch.
2. Verify CI, security gates, and GHCR image digests from `Build & Publish Container Artifacts`.
3. Trigger `Deploy to Production` (`workflow_dispatch` with 40-char SHA + `YES_DEPLOY_PROD` + `production` approval), which executes `infrastructure/scripts/deploy.sh` (backup -> pull -> `alembic upgrade head` -> `up -d` -> `smoke.sh`).
4. Verify live endpoints via `infrastructure/scripts/smoke-test.ps1` and `tests/deployment/smoke.py`.
