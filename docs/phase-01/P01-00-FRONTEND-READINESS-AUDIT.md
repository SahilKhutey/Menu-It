# P01-00 — Frontend Readiness Audit

**Phase:** MENU-IT-P01 — Product Experience & Application Shell  
**Branch:** `develop` (`cebb85a`)  
**Package Manager:** `pnpm@11.11.0`  
**Audit Date:** 2026-11-27  

---

## 1. Executive Summary

The `Menu-it` monorepo already has a functioning foundational frontend baseline across `apps/web`, `apps/admin`, and four workspace packages (`@menu-it/design-tokens`, `@menu-it/theme-engine`, `@menu-it/ui`, `@menu-it/shared-types`). All 6 workspace packages pass `pnpm typecheck` and existing Vitest unit tests (`apps/web`: 5 passed, `apps/admin`: 1 passed).

However, the frontend currently lacks a shared **Application Shell**, **Configuration-Driven Navigation** (desktop sidebar + mobile drawer), **Context-Specific Layouts** (`DashboardLayout`, `AuthLayout`, `SettingsLayout`, `PublicLayout`), **Route Groups & Auth Guards**, and **Application Feedback** (`Toast`, `Alert`, `ConfirmDialog`). In addition, several existing FCD-15 settings pages use unconfigured Tailwind utility classes, and `globals.css` references CSS custom properties not defined in `@menu-it/design-tokens`.

---

## 2. Audit Matrix

| Audit Category | Current State & Findings |
|---|---|
| **Framework** | `next@^14.1.4`, `react@^18.2.0`, `react-dom@^18.2.0` in both `@menu-it/web` (port 3000) and `@menu-it/admin` (port 3001). App Router is enabled. |
| **Type System** | TypeScript `^5.4.3` in apps (`^5.8.2` at root & packages). `strict: true`, `noEmit: true`, `moduleResolution: "bundler"`, path alias `@/* -> ./src/*` in both `apps/web` and `apps/admin`. `pnpm typecheck` passes with 0 errors. |
| **Workspace** | `pnpm-workspace.yaml` includes `apps/*`, `packages/shared-types`, `packages/design-tokens`, `packages/theme-engine`, `packages/ui`. Root `package.json` defines `dev`, `build`, `lint`, `typecheck`, `test`, `format`, `validate`. Note: `frontend/` is a legacy standalone app (`modularmenu-frontend`) outside `pnpm-workspace.yaml`. |
| **Routing** | **`apps/web`**: `/`, `/onboarding/organization`, `/dashboard/organizations`, `/dashboard/organizations/[organizationId]` (`members`, `restaurants`, `restaurants/new`, `branches`, `branches/new`, `settings`), `/dashboard/restaurants/[restaurantId]/settings` (`profile`, `branding`, `hours`, `services`, `operations`, `branches`, `public-profile`). Standard `loading.tsx`, `error.tsx`, `not-found.tsx`, `manifest.ts` exist. **Missing**: `(public)`, `(auth)` (`/login`, `/register`, `/forgot-password`, `/verify-email`), `(dashboard)` route groups, and `/restaurants`, `/about`, `/menus`, `/orders`, `/tables`, `/customers`, `/analytics`. **`apps/admin`**: `/`, `/organizations`, `/restaurants`, `/branches`. |
| **Layout** | `apps/web/src/app/layout.tsx` and `apps/admin/src/app/layout.tsx` wrap children in `<ThemeProvider defaultMode="system">`. No `DashboardLayout`, `AuthLayout`, `SettingsLayout`, `PublicLayout`, `AppShell`, `AppHeader`, `AppSidebar`, or `PageContainer` components exist yet. `apps/web/src/app/page.tsx` inlines a landing `.app-shell` and `.app-header`. Dashboard pages render bare `<Container>` or `<main>` without a sidebar or header. |
| **Components** | `@menu-it/ui` exports: `Container`, `Grid`, `Stack`, `Button`, `Input`, `Card`, `Badge`, `Table`, `Dialog`, `Tabs`, `Avatar`, `Skeleton`, `EmptyState`. **Missing**: `Textarea`, `Select`, `Checkbox`, `Radio`, `Switch`, `Modal`, `Dropdown`, `Tooltip`, `Spinner`, `Alert`, `Toast`, `ConfirmDialog`, `Pagination`, `Progress`. No `@testing-library/react` component unit tests exist in `packages/ui`. |
| **Styling & Tokens** | `@menu-it/design-tokens` provides `primitives/colors.css`, `semantic/theme.css`, `typography/typography.css`, `spacing/spacing.css`, `breakpoints/breakpoints.css`, and `index.css` (including `:focus-visible` and `prefers-reduced-motion`). **Defect**: `apps/web/src/app/globals.css` references undefined tokens (`--card`, `--card-foreground`, `--primary-hover`, `--radius-full`, `--transition-fast`, `--font-family-sans`). **Defect**: FCD-15 settings pages use Tailwind classes (`mx-auto`, `max-w-5xl`, `grid`, `sm:grid-cols-2`, etc.) without Tailwind CSS installed in `apps/web`. |
| **Themes** | `@menu-it/theme-engine` provides `ThemeProvider`, `useTheme`, `applyTheme`, `clearCustomTheme`, contrast resolvers, and presets. Supports `light`, `dark`, `system` modes via `data-theme` on `<html>`, `localStorage` persistence (`menu-it-theme-mode`), and restaurant custom theme overrides. **Gap**: No UI theme-switcher component in the shell; `ThemeProvider` initializes `resolvedMode` to `'light'` before mount, which can cause a brief visual flash without an inline pre-hydration script. |
| **API Integration** | `apps/web/src/services/api-client.ts` (and `apps/admin/src/services/api-client.ts`) implement `apiRequest<T>()` and `APIClientError` with `Bearer` token, `Idempotency-Key`, `X-Request-ID`, `204` handling, and `APIResponse<T>` envelope validation. `org-api.ts`, `restaurant-config-api.ts`, and `health-service.ts` build on it. **Gap**: Uses `NEXT_PUBLIC_API_BASE_URL` directly; no `AbortController` request timeout; no centralized `api.config.ts`. |
| **Auth & Access** | No frontend auth context, session provider, login/register pages, or Next.js server-side route protection/middleware exists yet in `apps/web` or `apps/admin`. |
| **Testing** | Root `vitest.config.mjs` (node environment) covers `apps/*/tests/**` and `packages/*/tests/**`. `playwright.config.ts` targets `./tests/e2e` with `web` (3000) and `admin` (3001) `webServer` entries. Existing E2E specs: `critical-flows.spec.ts`, `fcd14-journeys.spec.ts`, `fcd15-journeys.spec.ts`, `journeys.spec.ts`. **Gap**: `vitest` uses `environment: 'node'`; DOM/React component testing needs `jsdom` + `@testing-library/react` + `@testing-library/user-event` (and `@axe-core/playwright` for P01-10). |

---

## 3. Incomplete, Missing, or Conflicting Functionality Register

1. **Missing Application Shell (`P01-01`)**: No `AppShell`, `AppHeader`, `AppSidebar`, `AppFooter`, `MainContent`, or `PageContainer` in `apps/web` or `apps/admin`.
2. **Missing Navigation System (`P01-02`)**: No `navigation.config.ts`, no sidebar route highlighting, no accessible mobile drawer, and broken header links (`/restaurants`, `/about`, `/login` return 404).
3. **Missing Layout Engine (`P01-03`)**: Dashboard and settings routes have no shared `DashboardLayout` / `SettingsLayout`; auth pages have no `AuthLayout`.
4. **Unstyled Tailwind Classes in FCD-15 Pages (Defect)**: `apps/web/src/app/dashboard/restaurants/[restaurantId]/settings/**` uses Tailwind utility classes without Tailwind installed in `@menu-it/web`.
5. **Undefined CSS Tokens in `apps/web/src/app/globals.css` (Defect)**: References `--card`, `--card-foreground`, `--primary-hover`, `--radius-full`, `--transition-fast`, `--font-family-sans` which are missing from `@menu-it/design-tokens`.
6. **Missing UI Components (`P01-04`, `P01-09`)**: `@menu-it/ui` lacks form controls (`Select`, `Textarea`, `Checkbox`, `Radio`, `Switch`), overlays/feedback (`Alert`, `Toast`, `ConfirmDialog`, `Tooltip`, `Dropdown`, `Spinner`, `Pagination`), and component unit tests.
7. **Missing Auth & Protected Routing (`P01-07`)**: No `(public)`, `(auth)`, `(dashboard)` route groups or session/permission guards.
8. **Missing API Timeout & Server Config (`P01-11`)**: `apiRequest` lacks request timeout (`AbortController`) and `apps/web/src/config/api.config.ts`.

---

## 4. Required Dependency Changes

- **Keep**: `next@^14.1.4`, `react@^18.2.0`, `react-dom@^18.2.0`, `vitest@^5.1.1`, `@playwright/test@^1.65.1`, `typescript@^5.8.2`.
- **Add for Component & Accessibility Testing (devDependencies)**:
  - `jsdom` (or `happy-dom`), `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` (for `packages/ui` and `apps/web` / `apps/admin` component unit tests).
  - `@axe-core/playwright` (for `P01-10` automated WCAG 2.2 AA accessibility scans).
- **Icons (optional / recommended for P01-04)**: `lucide-react` in `@menu-it/ui` / `apps/web` (already used in `frontend/`, clean tree-shakeable SVG icons).

---

## 5. Existing-Code Preservation Strategy

1. **Preserve `@menu-it/design-tokens`, `@menu-it/theme-engine`, `@menu-it/ui`, `@menu-it/shared-types`**: Extend existing packages and exports rather than creating duplicate `packages/design-system` directories.
2. **Preserve `apps/web/src/services/*` and `apps/admin/src/services/*`**: Keep `apiRequest`, `APIClientError`, `org-api.ts`, `restaurant-config-api.ts`, `health-service.ts`, and `lib/api/client.ts` intact; enhance `api-client.ts` with timeout and `api.config.ts`.
3. **Preserve all FCD-14 & FCD-15 routes**: Keep all `/dashboard/organizations/**`, `/dashboard/restaurants/**`, and `/onboarding/organization` routes working; wrap them cleanly via route-group `layout.tsx` without breaking existing URLs or E2E tests (`fcd14-journeys.spec.ts`, `fcd15-journeys.spec.ts`).
4. **Do not modify `frontend/`**: Treat `frontend/` as legacy reference outside the active pnpm workspace.

---

## 6. Exact File Plan for Batch 1 (`P01-01` — Application Shell)

| Action | File Path | Purpose |
|---|---|---|
| Create | `apps/web/src/config/app.config.ts` | App metadata, shell title, default brand config |
| Create | `apps/web/src/components/shell/AppShell.tsx` | Central shell (`AppSidebar` + `AppHeader` + `#main-content` + overlay slot) |
| Create | `apps/web/src/components/shell/AppHeader.tsx` | Top bar with mobile menu trigger, breadcrumbs slot, org/branch selector slot, notifications slot, user menu slot |
| Create | `apps/web/src/components/shell/AppSidebar.tsx` | Primary navigation sidebar (prepared for P01-02 config) |
| Create | `apps/web/src/components/shell/AppFooter.tsx` | Standardized shell footer |
| Create | `apps/web/src/components/shell/MainContent.tsx` | Accessible `<main id="main-content" tabIndex={-1}>` container |
| Create | `apps/web/src/components/shell/PageContainer.tsx` | Standardized page header (`title`, `description`, `actions`) and body |
| Create | `apps/web/src/components/shell/index.ts` | Barrel export for shell components |
| Modify | `apps/web/src/app/globals.css` | Add `.app-shell`, `.app-shell__main`, `.app-shell__content`, `.page-container` styles using `@menu-it/design-tokens` variables |
| Create | `apps/web/tests/unit/app-shell.test.tsx` | Unit tests `P01-01-T01` through `P01-01-T07` |
