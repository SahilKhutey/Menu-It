# Phase 11 Tasklog — Customer Experience & Engagement (`P11-00` – `P11-12`)

- **P11-00**: Completed foundation audit (`docs/phase-11-customer-experience/00-foundation-audit.md`, `01-system-architecture.md`, `03-customer-data-model.md`, `04-api-contracts.md`).
- **P11-01 – P11-12 Backend**:
  - Created `apps/api/alembic/versions/0019_phase11_customer_experience.py` and `apps/api/src/menu_it/database/models/customer_experience.py` (15 tables: `customer_profiles`, `customer_addresses`, `customer_consents`, `customer_favorites`, `reviews`, `rating_aggregates`, `loyalty_programs`, `loyalty_accounts`, `loyalty_transactions`, `promotions`, `promotion_redemptions`, `notification_preferences`, `support_tickets`, `support_ticket_messages`, `customer_engagement_daily`).
  - Added Phase 11 RBAC permissions (`customers:read`, `customers:manage`, `reviews:moderate`, `loyalty:manage`, `promotions:manage`, `support:manage`).
  - Implemented services in `apps/api/src/menu_it/services/customer_experience.py` and endpoints in `apps/api/src/menu_it/api/v1/endpoints/customer_experience.py` (`/customer/*`, `/public/restaurants/{slug}/reviews|promotions`, `/engagement/*`).
- **P11 Frontend & Tests**:
  - Built Merchant CRM workspace (`apps/web/src/app/(dashboard)/customers/page.tsx`) and Customer Self-Service portal (`apps/web/src/app/(public)/account/page.tsx`) with `apps/web/src/lib/api/customer-experience.ts`.
  - Added unit tests in `apps/api/tests/unit/test_phase11_customer_experience.py`.
