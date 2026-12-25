# Phase 00 — Existing System Audit and MVP Baseline Report

**Date:** 2026-12-06  
**Product:** Menu-It  
**Scope:** Audit of `FCD-01` through `FCD-15`, `P01` through `P13`, monorepo packages (`apps/*`, `packages/*`), database migrations, and MVP readiness against the Menu-It MVP Product Development Plan.

---

## 1. Authoritative Runtime & Documentation Reconciliation

### 1.1 Active vs. Legacy Workspace Structure

| Area | Authoritative Active Path | Legacy / Superseded Path | Status |
| :--- | :--- | :--- | :--- |
| **Backend API** | `apps/api/src/menu_it/` (`menu_it.main:app`) | `backend/app/` | `apps/api` is authoritative (`compose.yaml`, `ci.yml`, `P13-00-01`). |
| **Database Migrations** | `apps/api/alembic/versions/` (`0001`–`0020`) | `backend/migrations/` | Single Alembic head: `0020_phase12_analytics_admin_integrations`. |
| **Merchant & Customer Web** | `apps/web/` (`@menu-it/web`, port `3000`) | `frontend/` | Next.js `15.5.29` App Router is authoritative. |
| **Platform Admin Console** | `apps/admin/` (`@menu-it/admin`, port `3001`) | `frontend/src/app/platform/` | Next.js `15.5.29` App Router; currently exposes health check + static placeholder directories. |
| **Shared Packages** | `packages/shared-types`, `packages/design-tokens`, `packages/theme-engine`, `packages/ui` | `packages/contracts`, `packages/component-registry`, `packages/editor-engine`, `packages/menu-renderer` | First four are active pnpm workspace packages; the latter four are reference specs/utilities not wired into `apps/web`. |

### 1.2 Observed Baseline Verification Counts (2026-12-06)

- **Backend (`apps/api`):**
  - `pytest tests/`: **460 passed** (executed outside Windows sandbox because `asyncio` `socketpair` self-pipe requires loopback sockets).
  - `alembic heads`: Single head `0020_phase12_analytics_admin_integrations`.
  - `test_alembic_migration_lifecycle`: **1 passed** (`0001` through `0020` clean SQLite lifecycle).
  - `ruff check src tests`: **All checks passed**.
  - `ruff format --check src tests`: **470 files already formatted**.
- **Frontend & Shared Packages (`apps/web`, `apps/admin`, `packages/*`):**
  - `pnpm format:check`: **Passed** (Prettier).
  - `pnpm -r lint`: **Passed** (0 ESLint warnings or errors across `apps/admin` and `apps/web`).
  - `pnpm -r typecheck`: **Passed** across all 6 workspace TypeScript packages.
  - `pnpm test`: **45 passed** (`packages/ui`: 9 tests, `apps/admin`: 4 tests, `apps/web`: 32 tests).
- **Documentation Discrepancies Identified:**
  - `README.md` still documents the legacy `backend/` and `frontend/` directories and legacy `ARC-*` test counts (`618 passed` / `738/738`) instead of `apps/api`, `apps/web`, `apps/admin`, and `460` backend + `45` frontend baseline tests.
  - `docs/tasklogs/README.md` index stops at `FCD-15` and omits `phase-06-tasklog.md` through `phase-13-tasklog.md`.

---

## 2. FCD-01 through FCD-15 Audit Matrix

| Milestone | Scope | Implementation Status | Notes & Gaps |
| :--- | :--- | :--- | :--- |
| **FCD-01** | Development Environment & Monorepo | Implemented | Active pnpm + Python 3.12 layout works; `README.md` needs reconciliation. |
| **FCD-02** | Application Skeleton & Runtime | Implemented | FastAPI factory, lifespan, `/health`, `/health/live`, `/health/ready`, `/health/platform`, `/health/dependencies`. |
| **FCD-03** | Database Foundation & Alembic | Implemented | `apps/api/alembic` `0001`–`0020` clean single head; SQLite test engine + Postgres asyncpg support. |
| **FCD-04** | Multi-Tenant Core & RLS | Implemented | `TenantContext`, `X-Organization-ID`, composite tenant FKs, and PostgreSQL RLS policies across tenant migrations. |
| **FCD-05** | Identity, Auth & RBAC | Implemented (UX friction) | Argon2id, JWT access + HttpOnly refresh rotation, RBAC policies. `register` leaves user `PENDING_VERIFICATION`; `login` allows login, but UI tells user to verify email first with no local token path. |
| **FCD-06** | Domain Models & Value Objects | Implemented | Pure domain layers for org, restaurant, branch, menu, configuration, publishing. |
| **FCD-07** | API & Communication Infrastructure | Implemented | `APIResponse[T]` envelope, RFC 7807 / structured errors, `X-Request-ID`, idempotency, rate limiting. |
| **FCD-08** | Frontend Foundation & Design System | Implemented | `@menu-it/ui`, `@menu-it/design-tokens`, `@menu-it/theme-engine`, `AppShell`, `DashboardLayout`, `PublicLayout`. Missing header user sign-out menu. |
| **FCD-09** | Core Platform Services (`files`, `notifications`, `audit`) | Partially Integrated | File upload/download service (`POST /files`, `GET /files/{id}/content`) exists on backend, but `get_file_content` blocks anonymous access even for `PUBLIC` files, and `apps/web` has **zero** file upload integration. |
| **FCD-10** | Caching, Jobs & Outbox | Partially Integrated | `CacheService`, ARQ worker, `OutboxEventPublisher`. Menu publish/rollback/availability routes do not invalidate storefront cache keys. |
| **FCD-11** | Security, Reliability & Observability | Implemented | Request ID, security headers, circuit breaker, Prometheus metrics, audit events. |
| **FCD-12** | Automated Testing & CI/CD | Implemented | GitHub Actions workflows for Ruff, ESLint, TS, Vitest, Pytest, Alembic, Playwright, Security. |
| **FCD-13** | Foundational Integration & Release Baseline | Implemented | `seed_mvp.py` added; `tests/uat/` added. Real UI-to-API integration gaps remain (see §4). |
| **FCD-14** | Org, Restaurant & Branch Management | Broken UI Auth Wiring | Backend APIs work; `apps/web/src/app/onboarding/organization/page.tsx` and `/dashboard/organizations/*` pages omit `accessToken` when calling `org-api.ts`. |
| **FCD-15** | Restaurant Profile, Branding & Config | Broken API Client | Backend APIs work; `apps/web/src/services/restaurant-config-api.ts` prepends duplicate `/api/v1` and omits both `Authorization` and `X-Organization-ID` headers. |

---

## 3. MVP Feature Inventory & Integration Matrix

| MVP Capability | Backend API | Frontend UI | End-to-End Status |
| :--- | :--- | :--- | :--- |
| User Registration & Login | `POST /auth/register`, `/login`, `/refresh`, `/logout` | `(auth)/register`, `/login`, `/verify-email` | **Partial**: Works API-side; register UX warns to verify before sign-in; no header sign-out slot in dashboard. |
| Organization Onboarding & Workspace | `POST /organizations`, `GET /organizations`, `/me/*` | `/onboarding/organization`, `/dashboard/organizations/*` | **Broken**: Pages omit `accessToken`; `OrganizationContextProvider` lacks post-create refresh. |
| Restaurant & Branch Management | `POST/GET /organizations/{id}/restaurants`, `/branches` | `/dashboard/organizations/[id]/restaurants/*` | **Broken / Incomplete**: Pages omit `accessToken`; restaurant cards lack links to Settings, Menus, or Publishing. |
| Restaurant Profile, Hours & Services | `GET/PATCH /restaurants/{id}/profile`, `PUT /hours`, `/services`, `/operations` | `/dashboard/restaurants/[id]/settings/*` | **Broken**: `restaurant-config-api.ts` sends `/api/v1/api/v1/...` without Bearer token or `X-Organization-ID`; hours page hardcodes `09:00–22:00`. |
| Menu & Category CRUD | `GET/POST /restaurants/{id}/menus`, `/categories`, `/products` | `(dashboard)/menus`, `(dashboard)/menus/[menuId]` | **Partial**: Create works; **missing** edit/delete/duplicate/reorder UI & endpoints (`PATCH/DELETE` menu, category, product; dietary/allergen editor UI; error handling). |
| Product Media & Restaurant Logos | `POST /files`, `GET /files/{id}/content`, `MenuProductMedia` ORM | None | **Missing**: No product media endpoints, no public asset URLs in snapshots, `PUBLIC` file read blocked by auth, zero UI upload components. |
| Menu Customization & Visual Studio | `/branding`, `/menu-appearance`, `/localization`, `/preview` | `/settings/branding`, `/settings/menu-appearance` | **Broken & Fragmented**: Broken `restaurant-config-api.ts`; no presets/color pickers/WCAG validate/reset/logo/cover UI; `LivePreviewPanel` not unified with `theme-engine`. |
| Publishing, Rollback & QR Codes | `/menus/{id}/publish`, `/rollback`, `/restaurants/{id}/publish`, `/qr-codes/*` | `/publishing`, `/publishing/qr-codes`, `/menus/[menuId]` | **Partial**: SVG QR works; **missing** PNG QR download, printable QR sheet, rollback UI button, cache invalidation on menu publish/rollback. |
| Public Customer-Facing Digital Menu | `GET /public/storefront/{slug}`, `/public/qr/{code}` | `/r/[slug]`, `/restaurants/[slug]` | **Broken Schema**: Reads `appearance.template_id` & `prod.dietary_tags` instead of backend `layout` & `dietary_attributes`; renders `[object Object]` for allergens; omits logo, cover, and dish images. |
| Restaurant Operations Dashboard | `/me/business-context`, `/restaurants/{id}/publishing/overview` | Missing `/dashboard` home | **Missing**: No unified restaurant dashboard overview with onboarding checklist, status, quick availability controls, and shortcuts. |

---

## 4. Defect & Technical Debt Register

| ID | Severity | Component | Description |
| :--- | :--- | :--- | :--- |
| **D-01** | **Critical** | `apps/web/src/services/restaurant-config-api.ts` | Prepends `/api/v1/` onto `apiConfig.baseUrl` (already `/api/v1`) and omits `token` + `X-Organization-ID`. Breaks every restaurant settings screen. |
| **D-02** | **Critical** | `apps/web/src/app/onboarding/*`, `dashboard/organizations/*`, `lib/api/analytics-admin.ts` | Calls `org-api` / `apiRequest` without passing `accessToken`; `OrganizationContextProvider` does not auto-refresh after org/restaurant creation. |
| **D-03** | **Critical** | `apps/api/src/menu_it/api/v1/endpoints/files.py` | `get_file_metadata` and `get_file_content` use `Depends(get_authenticated_principal)` which raises HTTP 401 when unauthenticated, blocking `FileVisibility.PUBLIC` images on diner menus. |
| **D-04** | **Critical** | `apps/web/src/components/public/PublicStorefrontClient.tsx` | Contract mismatch: reads `appearance.template_id` / `show_descriptions` instead of `appearance.layout` / `show_item_descriptions`; reads `dietary_tags` instead of `dietary_attributes`; joins object `allergens` as `[object Object]`; ignores logo/cover/product images. |
| **D-05** | **High** | `apps/api/src/menu_it/api/v1/endpoints/menus.py` & `apps/web/.../menus/[menuId]/page.tsx` | Missing `PATCH/DELETE` endpoints and UI for menus, categories (including reorder), and products (including description, featured, duplicate, dietary/allergen editor, and `try/catch` error alerts). |
| **D-06** | **High** | Media Pipeline (`apps/api` + `apps/web`) | No endpoints or UI to upload, resize/optimize, associate, replace, or delete menu item images (`MenuProductMedia`) or branding `logo_asset_id`/`cover_asset_id`; snapshots lack image URLs. |
| **D-07** | **High** | Visual Studio (`branding`, `menu-appearance`, `theme-engine`) | `branding/page.tsx` and `menu-appearance/page.tsx` omit preset selector, color pickers, typography dropdown, contrast validation, reset, responsive column/card controls, and theme-engine token integration. |
| **D-08** | **High** | Publishing & QR (`publishing.py`, `menus.py`, `qr-codes/page.tsx`) | No PNG QR endpoint (`/qr-codes/{id}/png`), no printable QR layout, no rollback action in Menu Editor UI, and missing storefront cache invalidation on `publish_menu`, `rollback_menu`, and availability updates. |
| **D-09** | **High** | Dashboard & Navigation (`AppHeader`, `DashboardLayout`, `OrganizationRestaurantsPage`) | No `/dashboard` restaurant overview page, no header user menu/sign-out, no links from org restaurants to settings/menus, hardcoded hours in `hours/page.tsx`, missing `ConfirmDialog` on destructive actions. |
| **D-10** | **Medium** | `apps/web/src/app/(auth)/register/page.tsx` | Advises "Verify your email before signing in" with no local console-mode guidance or direct sign-in link even though backend login allows `PENDING_VERIFICATION`. |
| **D-11** | **Medium** | Docs & E2E Coverage | `README.md` & `docs/tasklogs/README.md` reference legacy paths/counts; Playwright E2E lacks full authenticated registration-to-QR-scan-to-menu-update workflow verification. |
