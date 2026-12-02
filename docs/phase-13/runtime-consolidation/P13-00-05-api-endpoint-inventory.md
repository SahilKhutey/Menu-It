# P13-00-05 — Active API Endpoint Inventory (`apps/api/src/menu_it/api/v1/router.py`)

28 routers registered under `/api/v1`:
- **Platform & Observability**: `health` (`/health`, `/health/live`, `/health/ready`, `/health/platform`, `/health/dependencies`), `metrics`, `system`, `database_health`, `files`, `notifications`, `internal_jobs`.
- **Identity & RBAC (Phase 02)**: `auth`, `identity`, `sessions`, `security`, `roles`.
- **Tenant & Config (Phase 03–04)**: `organizations`, `organization_extras`, `business_context`, `restaurants_router`, `branches`, `restaurant_configuration`, `restaurant_studio`.
- **Core Commerce & Operations (Phase 05–10)**: `menus`, `publishing`, `table_operations`, `ordering`, `payments`, `billing`, `kitchen`.
- **Engagement, BI, Admin & Integrations (Phase 11–12)**: `customer_experience` (`/customer/*`, `/public/restaurants/{slug}/*`, `/engagement/*`), `analytics_admin` (`/restaurant/analytics/*`, `/restaurant/integrations/*`, `/restaurant/webhooks/*`, `/restaurant/reports/exports/*`, `/restaurant/audit/events`, `/platform-admin/*`).
