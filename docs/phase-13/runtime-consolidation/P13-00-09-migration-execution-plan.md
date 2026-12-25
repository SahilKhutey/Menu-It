# P13-00-09 — Migration & Hardening Execution Plan

1. **Batch 01 — Runtime Consolidation (`COMPLETED` on `develop`)**: Standardized `compose.yaml`, `compose.production.yaml`, and documentation on `apps/api`, `apps/web`, `apps/admin`, and `apps/api/alembic`. Legacy `backend/` and `frontend/` remain archived until final deletion sign-off.
2. **Batch 02 — Security Remediation (`IN PROGRESS`)**: `security.yml` fail-closed (`|| true` removed); Bandit findings remediated (`0` medium/high issues). Remaining: upgrade `next` (`^14.1.4`) and lockfile transitive dependencies to clear the 30 `pnpm audit --prod` findings (`2 low | 14 moderate | 11 high | 3 critical`).
3. **Batch 03–04 — Business Integration & QA (`VERIFIED IN UNIT/E2E`)**: `78` backend unit/E2E tests passed; `@menu-it/web` (`39/39` routes) and `@menu-it/admin` (`7/7` routes) production builds passed; `smoke.py --in-process` passed.
4. **Batch 05–08 — Infra, DR & Launch (`PENDING LIVE ENV`)**: Configure `STAGING_*` and `PROD_*` GitHub secrets, run live `k6` load tests, execute `pg_dump`/`pg_restore` drill, and complete pilot UAT.
