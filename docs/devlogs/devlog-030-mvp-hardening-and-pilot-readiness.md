# Devlog-030 — MVP Hardening, Adversarial Security Audit & Pilot Readiness

**Date:** 2026-12-24  
**Branch:** `develop` (above `9bc94ad`)  
**Scope:** Waves Q–AE — End-to-end polish, deployment hardening, adversarial security/RLS audit, and Phase 10/11 pilot deliverables  
**Verification Report:** [`docs/mvp/phase-08-verification-report.md`](../mvp/phase-08-verification-report.md)  
**Pilot Playbook:** [`docs/mvp/phase-10-pilot-playbook.md`](../mvp/phase-10-pilot-playbook.md)

---

## 1. Summary

Following the committed product baseline (`9bc94ad`), Waves Q–AE completed production-build polish, deployment script and documentation reconciliation, and a full adversarial audit across `apps/api`, `alembic/versions/`, `apps/web`, `apps/admin`, Dockerfiles, and `infrastructure/`.

## 2. Key Changes

- **Security & Auth (`apps/api`):**
  - Restricted `X-User-ID` header fallback strictly to `app_env == "test"` (scoped to the 3 legacy test suites).
  - Enforced `PlatformRole.PLATFORM_ADMIN` on platform-admin mutations; added DNS-resolving SSRF protection (`follow_redirects=False`) for outbound webhooks and HTTP integration adapters; scoped engagement analytics, loyalty, promotions, usage `dedup_key`, and integration `idempotency_key` by `organization_id`.
  - Hardened `auth.py` cookie deletions (`domain`/`secure`/`samesite`/`httponly`), email failure logging, UUID idempotency keys, file upload bounds (`413` / `nosniff` / required org on `TENANT_PRIVATE`), cached variant MIME detection, and `asyncio.to_thread` Pillow resizing.
  - Sanitized export `Content-Disposition` headers, rejected duplicate DLQ replays (`409`), verified restaurant ownership in `restaurant_studio.py`, and enforced branch permissions on `list_sections`.
- **PostgreSQL RLS & Runtime 500 Fixes (`apps/api`, `alembic`):**
  - Fixed `set_database_tenant_context` call in `api/dependencies/tenant.py` (`ctx` instead of `ctx.organization_id`), wired context setting into `tenancy/dependencies.py` and `worker.py` (plus `engine.dispose()` on shutdown).
  - Widened PostgreSQL `alembic_version.version_num` to `VARCHAR(64)` in `alembic/env.py` for revision `0020` (`41` chars) and fixed `0021_unify_rls_and_phase11_12.py` table names, omitted tenant tables, nullable-org isolation, role preservation, and reversible `downgrade()`.
  - Fixed `WebhookDelivery` (`event_id`, `response_code`, `response_summary`), `Refund.branch_id` filtering and discount double-subtraction in `RestaurantAnalyticsService.get_overview`, `tbl.operational_status` / `row.session_status` SSE payloads, and parent `KitchenTicket.branch_id` lookup.
- **Web Storefront, Auth & Settings (`apps/web`):**
  - Fixed `/orders/[orderId]` polling loop and surfaced `?paymentError=init_failed`; switched SSR media URLs to `apiConfig.publicBaseUrl`; escaped JSON-LD `<` as `\u003c`; wired `NEXT_PUBLIC_SITE_URL` in web builds and normalized sitemap/robots URLs.
  - Hardened `verify-email` single-use auto-verification, `/\` open-redirect checks on `login`/`register`, `?next=` forwarding, invalid QR notices on `/r/[slug]` and `/r/[slug]/t/[token]`, and `/restaurants` error state.
  - Hardened `PublicStorefrontClient.tsx` (active tab derivation, branch switch clearing table/session params, delivery-only stores, restaurant-timezone open/closed status, debounced search analytics, image `onError`, `showPrices` in modal, split error states, empty cart drawer, per-item busy guards + cap `50`, stale promo invalidation, stable checkout idempotency key).
  - Fixed split-shift preservation and surfaced exception errors in `hours/page.tsx`, added `ConfirmDialog` for session revocations and org/branch actions, prevented stale tenant state across dashboard/settings/org views, and fixed busy-button WCAG 2.2 AA contrast in `packages/ui`.
- **Platform Admin Console (`apps/admin`):**
  - Added single-flight 401 token refresh, distinguished `403` vs network/5xx errors on login, moved Sign Out into `AdminShell.tsx`, required `component`/`summary` in `createIncident` (fixing HTTP 422), and added confirmation dialogs, server-side search (`q`), Refresh, loading spinners, and logout resets.
- **Deployment, Catalogues & Docs:**
  - Reconciled `docs/deployment/*.md`, `README.md`, `infrastructure/compose/.env.production.example`, `infrastructure/scripts/{deploy,migrate,rollback,smoke}.sh`, `deployment/scripts/{install,backup,restore}.sh`, `tests/deployment/smoke.py`, `infrastructure/proxy/Caddyfile` security headers, and `apps/api/.dockerignore` / Dockerfile `127.0.0.1` healthchecks.
  - Reconciled all 21 stale pre-rename assertions in `tests/infrastructure/test_arc11_infrastructure_catalogue.py` and `tests/security/test_arc12_security_catalogue.py` (`270 passed`).
  - Added `docs/mvp/phase-10-pilot-playbook.md`.

## 3. Verification Snapshot

- `ruff format --check` (`484 files`) & `ruff check`: passed.
- `alembic heads`: `0021_unify_rls_phase11_12 (head)`.
- Backend `pytest`: `331 passed` (`unit`, `security`, `uat`) and `147 passed` (`api`, `contract`, `integration`, `uat`) — **475 unique tests passed** (3 `uat` overlap).
- Root infra/security catalogues: **270 passed**.
- Frontend/UI: `pnpm -r typecheck`, `pnpm -r lint`, `pnpm test` (`packages/ui`: 9, `apps/admin`: 6, `apps/web`: 57), `pnpm build` (`@menu-it/admin`: 9 static pages; `@menu-it/web`: 40 routes).
- Live stack (`verify_all_live.py`): clean `0001`–`0021` migration, `seed_mvp`, `worker.run_once()`, `HEALTH_PLATFORM: 200`, 20 web/admin routes `200`, Playwright Chromium **`99 passed (48.3s)`**.

## 4. External Follow-Ups Before Production Cutover

- Run `docker build` (Linux `output: 'standalone'`), `caddy validate`, and live PostgreSQL `0021` RLS migration tests in CI / staging (not installed on local Windows host).
- Provision production secrets/services (PostgreSQL, Redis, S3/R2, SMTP, HTTPS domains, `AUTH_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `PAYMENT_WEBHOOK_SECRET`, optional Razorpay keys) and execute the 3–5 restaurant pilot via `docs/mvp/phase-10-pilot-playbook.md`.
