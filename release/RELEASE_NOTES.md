# Menu-It v0.1.0 — Actual Launch MVP & Application Package Release Notes

## Release Summary

Menu-It `v0.1.0` delivers the complete working multi-tenant restaurant SaaS Launch MVP, Application Framework, Shell UI/UX, and reproducible Application Package pipeline. It unifies the FastAPI backend (`apps/api`), customer/merchant web app (`apps/web`), platform admin console (`apps/admin`), and five shared workspace packages (`@menu-it/api-client`, `@menu-it/design-tokens`, `@menu-it/shared-types`, `@menu-it/theme-engine`, `@menu-it/ui`).

---

## Included Capabilities

1. **Launch MVP Hardening (`129c4e8`):**
   - Razorpay Payment Links (`POST /v1/payment_links`), native webhook parsing and quarantine handling (`payment.captured`, `payment_link.paid`, `order.paid`, `payment.failed`, `payment_link.expired`, `payment_link.cancelled`), idempotent replay safety, and captured-transaction refund references.
   - Dynamic public storefront `payment_options` overlay (including test mode labeling and retry payment flow on `/orders/[orderId]`).
   - Bulk table QR generator (`POST /api/v1/restaurants/{restaurant_id}/qr-codes/bulk`) with idempotent `floor_tables` import and 2-column A4 printable QR sheet CSS.
   - Onboarding chain (`/onboarding/organization` → `/restaurants/new?onboarding=1` → `/dashboard`), clickable readiness checks, starter menu templates, CSV import (template download + 1 MB upload), and storefront loading skeleton.
2. **Stability & Warning Cleanup (`db841b0`):**
   - Relative Alembic config paths (`%(here)s/alembic` and `%(here)s/src`).
   - Migrated all 28 deprecated `HTTP_422_UNPROCESSABLE_ENTITY` constants to `HTTP_422_UNPROCESSABLE_CONTENT` (`fastapi>=0.117.0`).
   - Real app icons (`icon.svg`, `apple-icon.png`, `icon-192.png`, `icon-512.png`), platform-admin/products null guards, clean ESLint hook dependencies, and warning-free React test suites.
3. **Application Framework (`c3c022c`):**
   - Runtime capabilities endpoint (`GET /api/v1/system/capabilities`) reporting 14 active modules and non-secret runtime defaults.
   - Tightened credentialed CORS (`allow_headers` without `*`, `X-User-ID` restricted to `test` env).
   - Unified API clients with `X-Request-ID` propagation, timeouts, and security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, `poweredByHeader: false`).
   - Shell primitives: `AppCapabilitiesProvider`, `ErrorBoundary`, `NetworkStatusBanner`, `AccessGuard`, and `CommandPalette` (`Ctrl+K` / `⌘K`).
4. **Application Framework UI/UX (`25e2e16`):**
   - WCAG-checked orange brand design tokens (`packages/design-tokens/src/semantic/theme.css`).
   - Complete `NavIcon`/`BrandMark` set, icon-only collapsed desktop sidebar, mobile navigation drawer & 5-item bottom bar, sticky 10-link restaurant settings rail, dashboard loading & `not-found` views, and unified public/auth/admin shells.
5. **Application Package Pipeline (current release wave):**
   - Fixed `apps/api/pyproject.toml` `[tool.setuptools.package-data]` so `menu_it_api-0.1.0-py3-none-any.whl` bundles all 13 Jinja2 notification templates (previously 0).
   - Extracted shared `@menu-it/api-client` workspace package and wired `apps/web` and `apps/admin` onto it (`transpilePackages`, updated `pnpm-lock.yaml`).
   - Added cross-platform reproducible packager `scripts/build_app_package.py` plus `pnpm package`, `pnpm package:verify`, `pnpm openapi:export`, and `Makefile` targets (`package`, `package-verify`).
   - Added `apps/api/tests/unit/test_package_integrity.py` covering wheel template bundling, OpenAPI export routes, and checksum tamper rejection.

---

## Verification Metrics

- **Backend Quality (`pytest`):** 369 passed, 1 skipped (`tests/security/test_postgres_rls_live.py` requires `DATABASE_RLS_TEST_URL`).
- **Backend Static Analysis:** `ruff format --check` and `ruff check` passed cleanly across `apps/api/src`, `apps/api/tests`, and `scripts/build_app_package.py`.
- **Frontend Quality (`vitest`):** 32 test files, 91 tests passed (`@menu-it/api-client`: 3, `@menu-it/ui`: 9, `@menu-it/admin`: 8, `@menu-it/web`: 71).
- **Frontend Static Analysis & Build:** `pnpm lint` (0 ESLint warnings/errors), `pnpm typecheck` (7 workspace projects green), `pnpm build` (`@menu-it/admin`: 10 routes, `@menu-it/web`: 44 routes).
- **Application Package:** `menu_it_api-0.1.0-py3-none-any.whl` (465,722 bytes, 362 files, 13 notification templates), `openapi.json` (291 routes), single Alembic head `0024_ci_org_rest_status_ck` (24 revisions), 17 checksummed package files verified via `pnpm package:verify`.

---

## Known Limitations

- Docker CLI is not installed in the local verification environment; container image builds and Compose runtime smoke tests must be executed in CI or on a Docker-enabled host.
- `tests/security/test_postgres_rls_live.py` is skipped locally when `DATABASE_RLS_TEST_URL` is unset.
- Next.js 15 prints a deprecation warning during `next lint` recommending migration to the ESLint CLI before Next.js 16.

---

## Deployment & Packaging Reference

- **Build & verify package:** `pnpm package && pnpm package:verify` (or `make package && make package-verify`).
- **Export OpenAPI & capabilities only:** `pnpm openapi:export`.
- **Database migrations:** `alembic -c apps/api/alembic.ini upgrade head` applies revisions `0001` through `0024_ci_org_rest_status_ck`.
- **Release checksums:** Regenerate via `python scripts/build_app_package.py --update-release`.
- See [DEPLOYMENT_REFERENCE.md](./DEPLOYMENT_REFERENCE.md) for authoritative environment variables, ports, probes, and container execution settings.

---

## Release Identity

- **Version:** `v0.1.0`
- **Release Name:** Menu-It Actual Launch MVP & Application Package
- **Branch:** `actual_launch_mvp`
