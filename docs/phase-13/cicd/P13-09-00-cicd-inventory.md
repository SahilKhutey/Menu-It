# P13-09-00 CI/CD Inventory

## Audited Workflows (`.github/workflows/`)
- `ci.yml` (`CI Quality Orchestrator`): Prettier, Ruff, Pytest, ESLint, TypeScript, Vitest, Next.js builds, PostgreSQL 16 Alembic/RLS integration, and dependency audit.
- `security.yml` (`Security Scans & Quality Gates`): Bandit SAST, `pip-audit`, `pnpm audit --prod`, and Gitleaks secret scanning.
- `build-images.yml` (`Build & Publish Container Artifacts`): builds & pushes `menu-it-api`, `menu-it-web`, `menu-it-admin` to GHCR with provenance/SBOM and Trivy scanning.
- `deploy-staging.yml` (`Deploy to Staging`): triggered on `workflow_run` completion of `Build & Publish Container Artifacts` on `main` (or `workflow_dispatch`), executes `infrastructure/scripts/deploy.sh` via SSH and runs `tests/deployment/smoke.py`.
- `deploy-production.yml` (`Deploy to Production`): manual `workflow_dispatch` with `YES_DEPLOY_PROD` confirmation and `production` GitHub Environment approval.

## Gaps Found & Fixed
1. Removed `|| true` from `pnpm audit --prod` in `ci.yml`.
2. Added `gitleaks/gitleaks-action@v2` to `security.yml`.
3. Gated `build-images.yml` on `CI Quality Orchestrator` success (`workflow_run`), added `provenance: true`, `sbom: true`, GHA cache, and Trivy `HIGH,CRITICAL` scanning.
4. Added real host deployment scripts (`infrastructure/scripts/pre-deploy-backup.sh`, `deploy.sh`, `smoke.sh`, `rollback.sh`) and `infrastructure/compose/compose.menu-it.production.yaml`.
5. Updated `infrastructure/proxy/nginx.conf` upstreams from legacy `frontend:3000`/`backend:8000` to `web:3000`, `admin:3001`, and `api:8000`.
