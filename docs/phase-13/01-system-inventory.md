# Phase 13 — System Inventory (`P13-00`)

## 1. Backend (`apps/api`)
- **API Routers (`apps/api/src/menu_it/api/v1/router.py`)**: 26 routers covering Auth/Identity/Sessions/Security/Roles, Organizations/Restaurants/Branches/Configuration/Studio, Menus, Publishing, Table Operations, Ordering, Payments, Billing, Kitchen, Health, Metrics, System, Files, Notifications, Internal Jobs.
- **Database Models (`apps/api/src/menu_it/database/models/`)**: 39 model modules covering Phases 01–10 + FCD-09/FCD-10/FCD-11 (`User`, `Organization`, `Restaurant`, `Branch`, `Menu*`, `Publishing*`, `Table*`, `Order*`, `Payment*`, `Subscription*`, `Kitchen*`, `Notification*`, `EventOutboxModel`, `OrganizationAuditEvent`, `SecurityAuditEventModel`, `PlatformMembership`).
- **Missing Modules**: Phase 11 (`CustomerProfile`, `Review`, `Loyalty*`, `Promotion*`, `SupportTicket*`) and Phase 12 (`fact_*`, `Integration*`, `Webhook*`, `ReportExport*`, `/platform-admin/*`).

## 2. Frontend (`apps/web`)
- **Implemented Routes**: Auth (`/(auth)/*`), Onboarding, Organization & Restaurant Settings (`/dashboard/*`), Menus & Products, Publishing & QR Codes, Table Operations & Reservations, Orders Board & Public Tracking (`/orders/[orderId]`), Public Storefront (`/r/[slug]`, `/r/[slug]/t/[token]`), Finance & Billing, Kitchen Display & Stations.
- **Placeholder Routes**: `(dashboard)/customers/page.tsx` and `(dashboard)/analytics/page.tsx` currently render `EmptyState` placeholders.
- **Missing Routes**: Customer `/account/*` self-service portal (Phase 11) and `/platform-admin/*` control center (Phase 12).

## 3. Infrastructure & Tooling
- Root files: `compose.yaml`, `docker-compose.yml`, `Makefile`, `pyproject.toml`, `pytest.ini`, `vitest.config.mjs`, `playwright.config.ts`.
- GitHub Actions: 10 workflow definitions in `.github/workflows/`.
