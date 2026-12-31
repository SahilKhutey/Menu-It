# Menu-It v0.1.0 — Production Launch Checklist

This checklist records **verified engineering evidence** alongside **external production cutover actions** required before opening Menu-It to paying restaurants. Every status reflects real checks executed on branch `actual_launch_mvp`.

Status legend:

- `PASS` — Verified directly in this repository / environment.
- `SKIPPED` — Test exists and is wired, but required external env/infra is absent locally.
- `ACTION REQUIRED` — Must be executed by the operator on target staging/production infrastructure before launch.

---

## 1. Unit, Module & Service Verification

| Check                                                           | Status | Evidence                                                                                                                                                                     |
| :-------------------------------------------------------------- | :----: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API unit, security, contract, and UAT suites                    | `PASS` | `pytest` covers domain rules, value objects, RBAC, auth, idempotency, rate limits, payments, Razorpay webhooks, bulk QR, publishing, ordering, kitchen, analytics, packaging |
| Service module matrix (entitlements, business context, billing) | `PASS` | `apps/api/tests/unit/test_service_modules_matrix.py` (3/3 passed: suspended/limit enforcement, context scoping, FREE vs paid invoice settlement & idempotency)               |
| API integration test suite (all 49 files)                       | `PASS` | `pytest tests/integration` (122/122 passed against isolated async SQLite schema)                                                                                             |
| API wheel template bundling                                     | `PASS` | `menu_it_api-0.1.0-py3-none-any.whl` bundles all 13 Jinja2 notification templates (verified by `test_package_integrity.py`)                                                  |
| Shared `@menu-it/api-client` unit tests                         | `PASS` | `packages/api-client/tests/client.test.ts` (3/3 passed)                                                                                                                      |
| Shared `@menu-it/theme-engine` unit tests                       | `PASS` | `packages/theme-engine/tests/theme-engine.test.tsx` & `resolve.test.ts` (6/6 passed)                                                                                         |
| Shared `@menu-it/ui` unit & a11y tests                          | `PASS` | `packages/ui/tests/` (9/9 passed)                                                                                                                                            |
| Admin console unit tests                                        | `PASS` | `apps/admin/tests/unit/` (8/8 passed)                                                                                                                                        |
| Web application unit & matrix tests                             | `PASS` | `apps/web/tests/unit/` (26 files, 75 passed, including `ui-ux-framework-matrix.test.tsx`)                                                                                    |

---

## 2. UI/UX Framework, Accessibility & Responsive Verification

| Check                                        |      Status       | Evidence                                                                                                                                                                                                                             |
| :------------------------------------------- | :---------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WCAG 2.2 AA semantic token contrast audit    |      `PASS`       | Automated test parses `packages/design-tokens/src/semantic/theme.css` directly; all 22 light/dark foreground/background pairings ≥ 4.5:1                                                                                             |
| WCAG 2.2 AA live Axe scans (Web + Admin)     |      `PASS`       | Playwright Chromium + `@axe-core/playwright`: 40/40 passed across 34 web routes, 4 admin routes, skip link/tab focus, and login labels (fixed SC 2.5.3 `label-content-name-mismatch` on `AdminShell`, `AuthLayout`, and `AppHeader`) |
| Mobile 360px horizontal overflow check       |      `PASS`       | Playwright Chromium: 38/38 passed across 34 web routes + 4 admin routes (fixed `436px` overflow caused by fixed-width skeleton in `(dashboard)/loading.tsx` and non-wrapping form in `/operations/reservations`)                     |
| AppShell keyboard & mobile drawer lifecycle  |      `PASS`       | `Ctrl+K` CommandPalette toggle, sidebar collapse/expand (`aria-expanded`), Escape & backdrop drawer close, `AuthGuard`, `AppCapabilitiesProvider` fallback                                                                           |
| Shell E2E navigation & theme persistence     |      `PASS`       | `tests/e2e/phase01-shell.spec.ts` (4/4 passed)                                                                                                                                                                                       |
| Cross-browser compatibility smoke (Chromium) |      `PASS`       | `tests/e2e/compatibility/browser-smoke.spec.ts` (5/5 passed, including offline/online recovery)                                                                                                                                      |
| Firefox & WebKit Playwright E2E runs         | `ACTION REQUIRED` | Only Chromium is installed locally; run `pnpm test:e2e:firefox` and `pnpm test:e2e:webkit` in CI                                                                                                                                     |

---

## 3. Complete Application & End-to-End Verification

| Check                                                              |      Status       | Evidence                                                                                                                                                                                                                                                                                                                                                         |
| :----------------------------------------------------------------- | :---------------: | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Clean DB migration chain (`0001` → `0024_ci_org_rest_status_ck`)   |      `PASS`       | Verified single Alembic head and clean upgrade + `seed_mvp` execution                                                                                                                                                                                                                                                                                            |
| Full owner-to-customer MVP E2E journey                             |      `PASS`       | `tests/e2e/mvp-critical-journey.spec.ts` passed end-to-end (register → login → org/restaurant onboarding → profile/hours/branding/appearance → menu/category/dish/PNG upload/draft preview/publish → storefront publish → QR SVG/PNG → diner QR scan @ 390px + Axe scan → live stock toggle → diner refresh → analytics scan count → branch creation & override) |
| Public directory, error handling, auth guard & customer menu flows |      `PASS`       | `tests/e2e/critical-flows.spec.ts` (3/3 passed) & `tests/e2e/customer/menu-order.spec.ts` (2/2 passed against seeded `/r/pilot-bistro`)                                                                                                                                                                                                                          |
| Static analysis & typechecking                                     |      `PASS`       | `ruff format --check`, `ruff check`, `pnpm lint` (0 warnings/errors), `pnpm typecheck` (7 workspace projects)                                                                                                                                                                                                                                                    |
| Production Next.js builds                                          |      `PASS`       | `apps/admin` (10 routes) and `apps/web` (44 routes) built cleanly                                                                                                                                                                                                                                                                                                |
| Public asset cross-origin delivery                                 |      `PASS`       | `apps/api/src/menu_it/api/v1/endpoints/files.py` closes opened file streams and sets `Cross-Origin-Resource-Policy: cross-origin` for `PUBLIC` files                                                                                                                                                                                                             |
| Live PostgreSQL 17 RLS isolation test                              |     `SKIPPED`     | `apps/api/tests/security/test_postgres_rls_live.py` skipped locally (`DATABASE_RLS_TEST_URL` not configured); **must pass against non-superuser PostgreSQL 17 before launch**                                                                                                                                                                                    |
| Docker image builds & Compose runtime smoke                        | `ACTION REQUIRED` | `docker` CLI not installed locally; run `docker compose -f deployment/docker-compose.yml up -d --build` and `tests/deployment/smoke.py` on a Docker host                                                                                                                                                                                                         |
| Load & performance smoke (`k6`)                                    | `ACTION REQUIRED` | Execute `tests/load/public-menu.js` and `tests/performance/api-smoke.js` against staging                                                                                                                                                                                                                                                                         |

---

## 4. Packaging, Security & Release Readiness

| Check                                           |      Status       | Evidence                                                                                                                                                                                                                                                            |
| :---------------------------------------------- | :---------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Reproducible application package build & verify |      `PASS`       | `pnpm package && pnpm package:verify` verifies wheel templates (13), OpenAPI schema (291 routes), capabilities (14 modules), single Alembic head (`0024_ci_org_rest_status_ck`), deployment bundle, `manifest.json`, and SHA-256 `CHECKSUMS.txt`                    |
| Frozen lockfile consistency                     |      `PASS`       | `pnpm install --frozen-lockfile` passed across all 8 workspace projects                                                                                                                                                                                             |
| Credentialed CORS & security headers            |      `PASS`       | Wildcard `*` rejected; `X-User-ID` restricted to `test` env; API + Web + Admin emit `nosniff`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `poweredByHeader: false`                                                                                 |
| Release docs & checksums synced                 |      `PASS`       | `release/CHECKSUMS.txt` generated via `python scripts/build_app_package.py --update-release`                                                                                                                                                                        |
| Production secrets provisioned independently    | `ACTION REQUIRED` | Generate unique 64-hex values for `AUTH_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `PAYMENT_WEBHOOK_SECRET`, and strong `POSTGRES_PASSWORD`; set `APP_DEBUG=false`, `AUTH_COOKIE_SECURE=true`, `DOCS_ENABLED=false`                                                 |
| TLS reverse proxy & exact `CORS_ORIGINS`        | `ACTION REQUIRED` | Configure `infrastructure/proxy/Caddyfile` (`WEB_DOMAIN`, `ADMIN_DOMAIN`, `API_DOMAIN`, `ACME_EMAIL`) and exact HTTPS origins                                                                                                                                       |
| S3-compatible media storage & SMTP relay        | `ACTION REQUIRED` | Set `FILE_STORAGE_BACKEND=s3` + bucket credentials for multi-replica production and configure verified `SMTP_*` sender (SPF/DKIM/DMARC)                                                                                                                             |
| Live Razorpay credentials & webhook endpoint    | `ACTION REQUIRED` | For online payments, set `PAYMENT_GATEWAY_MODE=live`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, register webhook URL with matching `PAYMENT_WEBHOOK_SECRET`, and execute a ₹1 live test + refund (or keep `PAYMENT_GATEWAY_MODE=disabled` for cash/menu-only pilot) |
| Automated backups, restore drill & alerting     | `ACTION REQUIRED` | Enable `infrastructure/systemd/menu-it-postgres-backup.timer` + media backup timer, test restore with `deployment/scripts/restore.sh`, and hook Prometheus/alerting to `/api/v1/metrics` and `/api/v1/health/platform`                                              |

---

## 5. Go-Live Sign-Off Gate

- [ ] All `SKIPPED` and `ACTION REQUIRED` items above verified in staging/production.
- [ ] `DATABASE_RLS_TEST_URL` live PostgreSQL 17 RLS test green in CI/staging.
- [ ] `docker compose -f deployment/docker-compose.yml` running healthy (`api`, `worker`, `web`, `admin`, `postgres`, `redis`) with `GET /api/v1/health/platform` reporting `healthy`.
- [ ] Backup restore drill completed and rollback runbook confirmed (`deployment/scripts/restore.sh`, previous image tag retained).
- [ ] Legal links (`/privacy`, `/terms`), support email, and pilot restaurant onboarding contacts confirmed.
