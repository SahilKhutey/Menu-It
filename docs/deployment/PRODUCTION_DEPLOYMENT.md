# Production Deployment Guide (Managed SaaS)

**Menu-It Operational Documentation**

## 1. Prerequisites & Approvals

- Release branch / commit SHA has passed `.github/workflows/ci.yml` (`repository-validation`, `backend-quality`, `frontend-quality`, `database-integration`, and `security-scan`).
- Immutable container images (`menu-it-api`, `menu-it-web`, `menu-it-admin`) are built and published by `.github/workflows/build-images.yml`.
- Same 40-character commit SHA has been deployed and smoke-tested in staging via `.github/workflows/deploy-staging.yml`.
- `/opt/menu-it/.env.production` is provisioned on the host (mode `0600`) using `infrastructure/compose/.env.production.example` (including `ACME_EMAIL`, `WEB_DOMAIN`, `ADMIN_DOMAIN`, `API_DOMAIN`, `POSTGRES_*`, `DATABASE_URL`, `REDIS_URL`, `AUTH_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `PAYMENT_WEBHOOK_SECRET`, `CORS_ORIGINS`, `PUBLIC_WEB_BASE_URL`, plus SMTP, S3/R2, and optional Razorpay settings).

## 2. Automated Execution (Recommended)

Trigger `.github/workflows/deploy-production.yml` (`workflow_dispatch`) with:

- `commit_sha`: the full 40-character Git commit SHA verified in staging.
- `confirm_production`: `YES_DEPLOY_PROD`.

The workflow runs `infrastructure/scripts/deploy.sh` on the target host and executes `tests/deployment/smoke.py` against `PROD_API_URL`.

## 3. Manual Execution Procedure (Immutable GHCR Images + Caddy TLS)

```bash
# On the production host (/opt/menu-it)
export APP_DIR=/opt/menu-it
export COMPOSE_FILE=infrastructure/compose/compose.menu-it.production.yaml
export IMAGE_TAG="<40-char-commit-sha>"

# Preflight check (Docker, Compose, disk space, ports 80/443)
bash infrastructure/scripts/preflight.sh

# Backup -> pull -> alembic upgrade head -> compose up -d -> smoke.sh
bash infrastructure/scripts/deploy.sh

# External API smoke verification
API_BASE_URL="https://api.example.com" python tests/deployment/smoke.py
```

`infrastructure/scripts/deploy.sh` ensures `postgres` and `redis` are healthy before creating a fail-closed database backup (`pre-deploy-backup.sh`), pulls candidate images, runs `alembic upgrade head`, starts `api`, `worker`, `outbox-worker`, `web`, `admin`, and `proxy`, and validates all services via `infrastructure/scripts/smoke.sh` (container probes by default, or external `API_SMOKE_URL`, `WEB_SMOKE_URL`, `ADMIN_SMOKE_URL` when set).

For a self-contained single-host build-from-source pilot, copy `deployment/.env.example` to `.env`, populate all required secrets, and run:

```bash
docker compose -f deployment/docker-compose.yml up -d --build
API_BASE_URL="https://api.example.com" python tests/deployment/smoke.py
```

## 4. Rollback Procedure

```bash
APP_DIR=/opt/menu-it \
COMPOSE_FILE=infrastructure/compose/compose.menu-it.production.yaml \
bash infrastructure/scripts/rollback.sh
```

> Note: `infrastructure/compose/compose.production.yaml` is a legacy file using `API_INTERNAL_URL` without `redis`/`worker`/`outbox-worker`. Use `infrastructure/compose/compose.menu-it.production.yaml` for staging and production deploys.
