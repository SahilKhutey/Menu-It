# Phase 08 & 09 — MVP Verification, Security & Release Readiness Report

**Date:** 2026-12-07  
**Product:** Menu-It (`apps/api`, `apps/web`, `apps/admin`, `packages/*`)  
**Baseline Reference:** [`phase-00-mvp-baseline.md`](./phase-00-mvp-baseline.md)

---

## 1. Executive Summary

All critical, high, and medium defects identified in the Phase 00 baseline (`D-01` through `D-11`) — along with additional runtime bugs discovered during clean-database Alembic migration, file upload persistence, workspace hydration, and live availability toggling in Chromium E2E testing — have been resolved and verified end-to-end.

The authoritative MVP restaurant-owner-to-customer journey (`Registration -> Login -> Organization -> Restaurant -> Profile & Hours -> Branding & Menu Appearance -> Menu/Categories/Items/Dietary/Allergens/Image Upload -> Draft Preview -> Menu Publish & Storefront Publish -> QR Generation (SVG/PNG) -> Customer Unauthenticated Scan (/r/[slug]) -> Availability Toggle Reflection`) ran and passed against a fresh Alembic-migrated database and live Next.js + FastAPI servers.

---

## 2. Phase 00 Defect Register Closure (`D-01` – `D-11`)

| Defect | Closure Summary |
| :--- | :--- |
| **D-01** | Fixed duplicate `/api/v1` path handling and wired Bearer + `X-Organization-ID` propagation in `apps/web/src/services/api-client.ts` and `restaurant-config-api.ts`. |
| **D-02** | Wired `accessToken` and `useRestaurantScope()` across organization onboarding and dashboard workspace views with post-create context refresh. |
| **D-03** | Updated `GET /api/v1/files/{file_id}` and `/content` via `get_optional_principal` to permit anonymous reads only for `FileVisibility.PUBLIC`, enforcing strict membership checks and spoofed-header blocking on `TENANT_PRIVATE` assets. |
| **D-04** | Aligned `PublicStorefrontClient.tsx` with backend snapshot contracts (`layout`, `show_item_descriptions`, `dietary_attributes`, `allergen_code` + `declaration`, logo/cover URLs, border radius tokens, category tabs/sticky navigation, and card variants). |
| **D-05** | Implemented complete backend + UI CRUD, reordering, duplication, dietary/allergen selection, CSV import/export, and confirmation dialogs in `menus.py`, `menu_management.py`, `ProductEditorCard.tsx`, and `(dashboard)/menus/[menuId]/page.tsx`. |
| **D-06** | Added Pillow image resizing (`display`/`thumb`), `MenuProductMedia` endpoints and cloning, snapshot media URLs, and `ImageUploader` UI with format/size validation and progress states. |
| **D-07** | Integrated 6 presets (`RESTAURANT_THEME_PRESETS`) and tokens from `@menu-it/theme-engine`, WCAG contrast checks, logo/cover uploads, responsive column/card controls, and unified `<LivePreviewPanel />`. |
| **D-08** | Added `/qr-codes/{qr_id}/png` generation, printable SVG QR card sheet, rollback confirmation in menu editor, draft snapshot preview modal, and storefront cache invalidation across mutations. |
| **D-09** | Delivered `/dashboard` Operations Overview with readiness checks, branch selector, quick item availability toggles, header/navigation alignment, and `ConfirmDialog` confirmations. |
| **D-10** | Updated registration flow copy to clarify immediate sign-in alongside email verification option. |
| **D-11** | Reconciled `README.md`, `docs/tasklogs/README.md`, `compose.yaml` (`API_BASE_URL` / `NEXT_PUBLIC_API_BASE_URL`), `package.json` (`seed:mvp`), and added full-stack `tests/e2e/mvp-critical-journey.spec.ts`. |

### Additional Runtime Fixes Identified & Verified During Phase 08–09

- **Clean Migration Timestamps (`TimestampMixin` & `0010_fcd15_config`):** Added Python UTC `default`/`onupdate` factories in `apps/api/src/menu_it/database/models/mixins.py` and `server_default=sa.text("CURRENT_TIMESTAMP")` across all 10 configuration tables in `0010_create_fcd15_restaurant_configuration.py`, fixing clean `alembic upgrade head` + `seed_mvp` execution.
- **File Upload Transaction Persistence (`files.py`):** Added explicit `await session.commit()` and rollback guards on `POST /api/v1/files` and `DELETE /api/v1/files/{file_id}` so uploaded media assets persist across HTTP requests.
- **Live Item Availability Overlay (`menu_management.py`, `publishing.py`, `rules.py`):** Overlaid live `MenuProduct` availability on public snapshots without mutating ORM JSON, added `"out_of_stock"` handling to `resolve_product_availability`, and narrowed `PublishingService.get_public_storefront` exception handling to `MenuNotFoundError`.
- **Workspace Context Hydration Guard (`useRestaurantScope.ts`, settings pages, QR studio):** Added `resolveOptionalWorkspaceContext` and `disabled` guards on settings save actions and QR generation until auth + organization context hydrate.

- **Branch Overrides, Hours, Menu Selection & Operational Hubs (`Phase 02 / 07` Continuation):**
  - Added multi-branch menu selection (`menu_ids`, `default_menu_id`), service overrides, display/phone overrides, weekly operating hours overrides, and storefront cache invalidation across `restaurant_configuration.py` and `publishing.py`, exposed via [branches/page.tsx](../../apps/web/src/app/dashboard/restaurants/%5BrestaurantId%5D/settings/branches/page.tsx) and rendered on [PublicStorefrontClient.tsx](../../apps/web/src/components/public/PublicStorefrontClient.tsx) (including expandable weekly opening hours).
  - Upgraded `/analytics` with Menu Views, QR Scans, Item Views, and Menu Searches via `publishingApi`, fixed `/engagement/` organization headers in `api-client.ts`, aligned `127.0.0.1`/`localhost` cookie resolution in `api.config.ts`/`health-service.ts`, added auth hydration guards on `/customers`, `/platform-admin`, and `/account`, replaced `/products` and `/staff` stubs with live management views, fixed post-edit image replacement/removal state sync in `ProductEditorCard.tsx`, and added `/platform-admin/restaurants`, `/platform-admin/branches`, and interactive directory authentication inside `apps/admin`.

---

## 3. Verified Quality Gate Results (Post-Final-Edit)

- **Backend Lint & Format (`apps/api`):**
  - `ruff check src tests`: passed (`All checks passed!`)
  - `ruff format --check src tests`: passed (`477 files already formatted`)
- **Backend Automated Tests (`apps/api`):**
  - `alembic heads`: single head `0020_phase12_analytics_admin_integrations`
  - `python -m pytest tests/ --tb=short -q` (run outside Windows sandbox due to asyncio `socketpair` restriction): **469 passed**
- **Frontend & Shared Packages:**
  - `pnpm format:check`: passed (`All matched files use Prettier code style!`)
  - `pnpm -r lint`: passed (`✔ No ESLint warnings or errors` across `apps/admin` & `apps/web`)
  - `pnpm -r typecheck`: passed across all 6 TypeScript workspace packages
  - `pnpm test`: **68 passed** (`packages/ui`: 9 tests across 2 files; `apps/admin`: 6 tests across 4 files; `apps/web`: 53 tests across 20 files)
  - `pnpm build` (run outside Windows sandbox `.next` `mkdir` restriction): passed cleanly (`@menu-it/admin`: 7 static routes; `@menu-it/web`: 40 static/dynamic routes)
- **End-to-End, Accessibility & Mobile Verification (Live Stack: Alembic SQLite + Uvicorn + Next.js Production Servers):**
  - `pnpm test:e2e:chromium`: **99 passed** (0 WCAG 2.2 AA violations across all `@axe-core/playwright` scans, 0 horizontal overflow on 360px viewports, plus full owner-to-customer MVP critical journey covering QR analytics and branch overrides)
  - `pnpm exec playwright test --project=mobile-chrome`: **99 passed** (40.1s) on Pixel 7 emulation against the live stack

