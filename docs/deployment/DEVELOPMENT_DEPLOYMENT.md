# Development Deployment Guide

**Menu-It Operational Documentation**

## 1. Scope

Covers CI validation and containerized development deployment of the `develop` branch using the authoritative `apps/*` monorepo and root `compose.yaml`.

## 2. Automated Pipeline

Pull requests and pushes to `develop` or `main` trigger `.github/workflows/ci.yml`:

1. `repository-validation`: Prettier formatting (`pnpm format:check`).
2. `backend-quality`: Ruff format/lint checks and `python -m pytest tests/unit tests/security -v` inside `apps/api`.
3. `frontend-quality`: `pnpm -r lint`, `pnpm -r typecheck`, `pnpm test`, and Next.js builds for `@menu-it/web` and `@menu-it/admin`.
4. `database-integration`: `alembic heads` and `alembic upgrade head` against PostgreSQL 16.
5. `security-scan`: `pnpm audit --prod --audit-level high`.

## 3. Manual Container Deployment Procedure

```bash
# Pull latest code
git checkout develop
git pull origin develop

# Execute preflight checks (Docker, Compose, disk space, ports)
bash infrastructure/scripts/preflight.sh

# Build updated images from root compose.yaml
docker compose -f compose.yaml build

# Apply schema migrations
docker compose -f compose.yaml run --rm api alembic upgrade head

# Start or restart containers
docker compose -f compose.yaml up -d
```

For production-like host deployments, use `infrastructure/compose/compose.menu-it.production.yaml` and `infrastructure/scripts/deploy.sh` instead.
