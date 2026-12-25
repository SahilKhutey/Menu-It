# Staging Deployment Guide

**Menu-It Operational Documentation**

## 1. Scope

Pre-production staging environment mirroring the production stack (`infrastructure/compose/compose.menu-it.production.yaml`) at `/opt/menu-it-staging` with Caddy TLS termination.

## 2. Automated Execution (Recommended)

`.github/workflows/deploy-staging.yml` runs automatically after `Build & Publish Container Artifacts` succeeds on `main`, or manually via `workflow_dispatch` with a 40-character `commit_sha`. It deploys immutable GHCR images via `infrastructure/scripts/deploy.sh` and runs `python tests/deployment/smoke.py` against `STAGING_API_URL`.

## 3. Manual Deployment Procedure

```bash
# On the staging host (/opt/menu-it-staging)
export APP_DIR=/opt/menu-it-staging
export COMPOSE_FILE=infrastructure/compose/compose.menu-it.production.yaml
export IMAGE_TAG="<40-char-commit-sha>"

# 1. Run preflight host checks
bash infrastructure/scripts/preflight.sh

# 2. Ensure DB/Redis up, backup, pull images, migrate, restart, and run smoke.sh
bash infrastructure/scripts/deploy.sh

# 3. Verify external staging API endpoints
API_BASE_URL="https://api-staging.example.com" python tests/deployment/smoke.py
```

For quick local verification without an external server, run:

```bash
python tests/deployment/smoke.py --in-process
```
