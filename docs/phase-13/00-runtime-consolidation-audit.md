# P13-00-01 — Authoritative Runtime & Deployment Audit

## 1. Authoritative Runtime Decision
- **Authoritative Backend**: `apps/api/` (`menu_it.main:app`, Alembic migrations `0001`–`0020`, `apps/api/Dockerfile`).
- **Authoritative Frontends**: `apps/web/` (Customer storefront + Merchant dashboard, `apps/web/Dockerfile`) and `apps/admin/` (Platform admin, `apps/admin/Dockerfile`), sharing `@menu-it/*` packages under `packages/`.
- **Legacy Directories (`backend/`, `frontend/`, `infrastructure/docker/*.Dockerfile`)**: Deprecated earlier-generation prototype kept archived pending final removal; no longer referenced by `compose.yaml` or `infrastructure/compose/compose.production.yaml`.

## 2. Remediated Blockers
1. **Compose Alignment**: Updated `compose.yaml` and `infrastructure/compose/compose.production.yaml` to build/pull `menu-it-api`, `menu-it-web`, and `menu-it-admin` (`apps/*`) against `menu_it` PostgreSQL.
2. **Security Gate Enforcement**: Removed `|| true` failure suppression from `.github/workflows/security.yml` (`bandit`, `pip-audit`, `pnpm audit --prod --audit-level=high`).
3. **Image Publishing & Real Deployment Gates**: Updated `.github/workflows/build-images.yml` to push SHA-tagged images to `ghcr.io`, and replaced simulated `echo` deployment steps in `deploy-staging.yml` and `deploy-production.yml` with explicit secret/host checks, real Alembic migration execution, SSH compose rollout, and real `tests/deployment/smoke.py` verification.
4. **Dependency Health Checks**: Replaced hardcoded `notifications` / `jobs` status strings in `apps/api/src/menu_it/api/v1/endpoints/health.py` with real database-backed probes.
