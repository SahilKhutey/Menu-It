# P13-00-03 — Frontend Route Migration Matrix

| Legacy Route (`frontend/src/app/*`) | Feature | Authoritative Target (`apps/web` / `apps/admin`) | Classification | Verification Status |
| :--- | :--- | :--- | :--- | :--- |
| `page.tsx`, `(dashboard)/app/page.tsx` | Workspace home | `apps/web/src/app/page.tsx`, `dashboard/organizations/page.tsx` | Superseded | `PASSED` (`next build`) |
| `(dashboard)/app/menus/[menuId]/preview/page.tsx` | Menu studio preview | `apps/web/src/app/(dashboard)/menus/[menuId]/page.tsx`, `restaurants/[restaurantId]/settings/menu-appearance/page.tsx` | Superseded | `PASSED` (`vitest` + `next build`) |
| `(dashboard)/app/menus/[menuId]/publishing/page.tsx` | Publishing & QR | `apps/web/src/app/(dashboard)/publishing/page.tsx`, `publishing/qr-codes/page.tsx` | Superseded | `PASSED` (`next build`) |
| `(platform)/platform/page.tsx` | Platform admin | `apps/admin/src/app/*` & `apps/web/src/app/platform-admin/page.tsx` | Superseded | `PASSED` (`next build`) |
| `(public)/r/[slug]/page.tsx`, `[menuSlug]/page.tsx` | Public storefront | `apps/web/src/app/(public)/r/[slug]/page.tsx`, `r/[slug]/t/[token]/page.tsx` | Superseded | `PASSED` (`next build`) |
