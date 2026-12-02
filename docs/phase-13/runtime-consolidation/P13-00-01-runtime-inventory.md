# P13-00-01 — Authoritative Runtime Inventory

## Authoritative Runtime (`apps/*` + `packages/*`)
- **Backend API**: `apps/api/` (`menu_it.main:app`, Python 3.12, FastAPI, SQLAlchemy async, Alembic `0001`–`0020`).
- **Restaurant Web App**: `apps/web/` (Next.js 14, React 18, TypeScript).
- **Platform Admin App**: `apps/admin/` (Next.js 14, React 18, TypeScript — routes `/`, `/organizations`, `/restaurants`, `/branches`).
- **Shared Packages**: `packages/design-tokens`, `packages/shared-types`, `packages/theme-engine`, `packages/ui`.

## Legacy Prototype (`backend/`, `frontend/`)
- **Legacy Backend**: `backend/app/modules/*` (17 modules: `analytics`, `categories`, `components`, `customization`, `editor`, `food_items`, `identity`, `layouts`, `licensing`, `media`, `menus`, `organizations`, `pricing`, `publishing`, `rendering`, `restaurants`, `themes`) + `backend/migrations/`.
- **Legacy Frontend**: `frontend/src/app/*` (7 routes covering `/` -> `(dashboard)/app`, menu preview/publishing, `(platform)/platform`, and `(public)/r/[slug]`).
- **Status**: Superseded by `apps/api` + `apps/web` + `apps/admin`; retained archived until final removal sign-off.
