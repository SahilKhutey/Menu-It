# Phase 13 Tasklog — Production Readiness, Integration & Deployment (`P13-00` – `P13-15`)

- **P13-00 (Audits & Runtime Consolidation)**:
  - Completed `00-production-readiness-audit.md`..`04-test-strategy.md` and `00-runtime-consolidation-audit.md`.
  - Created `docs/phase-13/runtime-consolidation/P13-00-01`..`P13-00-09` mapping `apps/api`, `apps/web`, `apps/admin`, and `apps/api/alembic` (`0001`–`0020`) as authoritative.
  - Updated `compose.yaml`, `infrastructure/compose/compose.production.yaml`, and added `compose.p13.local.yaml`.
- **P13-01 (Security & Dependency Remediation)**:
  - Removed `|| true` from `.github/workflows/security.yml` (`bandit`, `pip-audit`, `pnpm audit --prod`).
  - Remediated Bandit findings in `analytics_admin.py` (`ip.is_unspecified`) and `renderer.py` (`# nosec B701`).
  - Upgraded `next` and `eslint-config-next` to `15.5.29` (with `postcss >=8.5.23` in `pnpm-workspace.yaml`) and migrated 16 dynamic route `params` props, clearing all 30 `pnpm audit --prod` vulnerabilities (`No known vulnerabilities found`).
- **P13-02 & P13-03 (Business Integration & Functional QA)**:
  - Added `docs/phase-13/business-integration/` (`P13-02-00`, `P13-02-12`, `P13-02-14`) and `docs/phase-13/qa/` (`P13-03-00`, `P13-03-08`, `P13-03-12`).
  - Added `.github/workflows/p13-functional-qa.yml`, Playwright spec `tests/e2e/customer/menu-order.spec.ts`, and `tests/unit/test_phase13_production_readiness.py`.
- **P13-04 & P13-05 (Performance & Database Engineering)**:
  - Added `performance/` k6 suite (`public-menu.js`, `customer-order.js`, `mixed-workload.js`, `test-profile.json`), `.github/workflows/p13-performance.yml`, and `docs/phase-13/performance/`.
  - Added `docs/phase-13/database/` (`P13-05-00`, `P13-05-07`, `P13-05-11`, `P13-05-12`).
- **CI/CD & Health**:
  - Updated `.github/workflows/build-images.yml`, `deploy-staging.yml`, `deploy-production.yml` and added DB-backed `notifications`/`jobs` probes + `/health/dependencies` in `health.py`.
- **P13-06 & P13-07 (Mobile & Cross-Browser Compatibility)**:
  - Added `.mobile-scroll-region`, `.mobile-bottom-action` (`env(safe-area-inset-bottom)`), `@media print` receipt rules, `max-width: 100%` media bounds, and `@media (prefers-reduced-motion: reduce)` to `apps/web/src/app/globals.css` and `apps/admin/src/app/globals.css`.
  - Extended `playwright.config.ts` with `firefox`, `webkit`, `mobile-chrome` (`Pixel 7`), `mobile-safari` (`iPhone 14`), and `tablet` (`iPad (gen 7)`), plus `tests/e2e/mobile/responsive-overflow.spec.ts` and `tests/e2e/compatibility/browser-smoke.spec.ts`.
  - Added `test:e2e*` scripts in `package.json` and reports under `docs/phase-13/mobile/` & `docs/phase-13/browser-compatibility/`.

### P13-08: Accessibility Compliance & Inclusive User Experience
- Audited 176 frontend files (`apps/web/src`, `apps/admin/src`, `packages/ui/src`).
- Added shared accessibility tokens (`packages/design-tokens/src/index.css`) and `packages/ui` primitives (`VisuallyHidden`, `SkipLink`, `ErrorSummary`, `LiveRegion`, `focus.ts`, `contrast.ts`, `announcements.ts`, `accessibility.css`), plus Tab focus trapping & trigger focus restoration in `Dialog`.
- Remediated admin skip link / `#main-content` landmark and storefront modal Escape handling, `aria-modal`, item removal `aria-label`, customer name `<label>`, and cart `<LiveRegion>` announcements.
- Installed `@axe-core/playwright`, added `tests/e2e/accessibility/accessibility.spec.ts` + `test:e2e:a11y` script + CI step in `.github/workflows/e2e.yml`, and authored `docs/phase-13/accessibility/P13-08-00..14` reports.

### P13-09: CI/CD Pipeline Finalization & Automated Release Engineering
- Removed `|| true` from `ci.yml` (`pnpm audit --prod --audit-level high`) and added `gitleaks/gitleaks-action@v2` secret scanning to `security.yml`.
- Updated `build-images.yml` to trigger on `CI Quality Orchestrator` completion (`workflow_run`), attach BuildKit provenance + SBOM, and enforce Trivy `HIGH,CRITICAL` scanning on GHCR images.
- Replaced direct runner DB migrations and unpinned SSH in `deploy-staging.yml` and `deploy-production.yml` with pinned `KNOWN_HOSTS` and host scripts (`infrastructure/scripts/pre-deploy-backup.sh`, `deploy.sh`, `smoke.sh`, `rollback.sh`).
- Added `infrastructure/compose/compose.menu-it.production.yaml` (`api`, `web`, `admin`, `postgres:16-alpine`, `redis:7-alpine`), updated `infrastructure/proxy/nginx.conf` upstreams (`web:3000`, `admin:3001`, `api:8000`), and authored `docs/phase-13/cicd/P13-09-00..14`.

### P13-10: Infrastructure Finalization, Production Hosting & Deployment Architecture
- Audited active runtime compatibility (`apps/api/src/menu_it/core/config.py` `case_sensitive=False` for `FILE_STORAGE_*`, `menu_it.platform.jobs.worker.WorkerSettings` ARQ entrypoint, `apps/web/src/config/api.config.ts`, and Next.js `standalone` config).
- Added `infrastructure/proxy/Caddyfile`, `infrastructure/compose/compose.staging.yaml`, `infrastructure/compose/.env.production.example`, and updated `infrastructure/compose/compose.menu-it.production.yaml` with `proxy` (`caddy:2`), `web`, `admin`, `api`, `worker` (`arq`), `postgres:16-alpine`, `redis:7-alpine`, and `edge`/`application`/`database` network segmentation.
- Added `infrastructure/scripts/host-bootstrap.sh`, `backup-postgres.sh`, `restore-postgres.sh`, `health-check.sh`, and `infrastructure/monitoring/prometheus.yml` + `alerts.yml`.
- Authored `docs/phase-13/infrastructure/P13-10-00..15`.

### P13-11: Backup, Disaster Recovery, Business Continuity & Recovery Engineering
- Implemented `infrastructure/scripts/backup-postgres.sh` (with `age` encryption, SHA-256 checksum, and `rclone` off-host upload/check), `backup-media.sh` (`restic` with hourly/daily/weekly/monthly retention), `restore-postgres-test.sh`, `restore-media-test.sh`, `verify-restored-database.sql`, and `recovery-health-check.sh`.
- Added systemd backup service/timer units (`infrastructure/systemd/menu-it-postgres-backup.{service,timer}`, `menu-it-media-backup.{service,timer}`, `backup.env.example`).
- Authored `docs/phase-13/disaster-recovery/P13-11-00..17` and `incident-response-runbook.md`.

### P13-12: Production Launch Readiness, UAT & Go-Live Engineering
- Audited active API routers (`apps/api/src/menu_it/api/v1/router.py`), migrations (`0020`), and security/readiness suites.
- Added `apps/api/tests/uat/test_restaurant_onboarding.py` and `apps/api/tests/security/test_tenant_isolation.py`.
- Added `infrastructure/scripts/pre-deploy-check.ps1`, `infrastructure/scripts/smoke-test.ps1`, and `docs/phase-13/launch-readiness/release-candidate.yaml`.
- Authored `docs/phase-13/launch-readiness/P13-12-00..14`.

### MVP Bootstrap & Production Build Verification
- Added idempotent MVP seed script (`apps/api/src/menu_it/scripts/seed_mvp.py`) and unit test (`apps/api/tests/unit/test_seed_mvp.py`) + root `seed:mvp` script in `package.json` to provision `pilot-owner@menu-it.local`, `pilot-hospitality`, `pilot-bistro`, `main-branch`, published `All Day Menu` (`Margherita Pizza`, `Paneer Tikka`), and QR code `pilot-main`.

### Post-P13-12 Stabilization & UX Hardening
- Removed shadowed duplicate `GET`/`PATCH /{organization_id}/settings` routes in `apps/api/src/menu_it/api/v1/endpoints/organization_extras.py`, eliminating all 6 FastAPI duplicate OpenAPI operation ID warnings (`717fcec`).
- Added `orderingApi.updateCartItem` and accessible `−`/`<output>`/`+` cart quantity controls + `<Alert variant="destructive">` cart error feedback in `apps/web/src/components/public/PublicStorefrontClient.tsx` (`717fcec`, `762ed7e`).
- Added `<nav aria-label="Admin sections">` and `<SkipLink />` / `<main id="main-content">` landmarks across `apps/admin/src/app/{page,organizations,restaurants,branches}/page.tsx` (`762ed7e`).

### MVP Storefront, Dashboard Hubs & Settings Polish
- Wired `/restaurants` (`apps/web/src/app/(public)/restaurants/page.tsx`) to live `GET /api/v1/public/sitemap/restaurants` with `<h1>` heading and storefront links (`05ecd95`), and fixed heading hierarchy in `/orders/[orderId]` (`05ecd95`).
- Upgraded `/about` (`apps/web/src/app/(public)/about/page.tsx`) with `<h1>` heading and capabilities overview (`f8c53a9`).
- Replaced `/products` and `/tables` placeholder stubs with active module hubs (`8ec7e35`), and expanded `/settings` (`apps/web/src/app/(dashboard)/settings/page.tsx`) to link to Profile, Security, Roles, Organizations, and Onboarding.

### Final MVP Accessibility & Operational Resilience Hardening
- Upgraded `/account` (`PublicLayout`, `<Alert>`, labelled token input), `/platform-admin` (`<SkipLink />`, `<main id="main-content">`, `Sign in` recovery link), `/analytics` & `/customers` (ARIA `tablist`/`tab`/`tabpanel`, `<h2>` hierarchy, labelled inputs, error alerts), `/kitchen` (ticket/item-scoped `aria-label` buttons, `<LiveRegion />`, `runKitchenAction` error handling), `/orders`, `/finance`, `/billing`, `/publishing/qr-codes`, and `/operations` (action `try/catch` alerts and contextual `aria-label`s).
- Added automated storefront unit test suite (`apps/web/tests/unit/public-storefront.test.tsx`).
