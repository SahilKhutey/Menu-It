# Phase 08 Completion Report — Ordering & Cart Management

**Phase:** Phase 08 (`P08-00` – `P08-12`)  
**Branch:** `develop`  
**Date:** 2026-11-28

---

## Summary of Implemented Deliverables

### 1. Domain, Permissions & Database (`0016_phase08_ordering`)
- **Permissions** (`apps/api/src/menu_it/authorization/permissions.py`, `policies.py`): added `order:accept`, `order:reject`, `order:prepare`, `order:ready`, `order:serve`, `order:dispatch`, `order:complete`, `order:modify`, and `order:history_read`.
- **Domain Rules** (`apps/api/src/menu_it/domain/ordering/rules.py`): `CartStatus`, `OrderType`, `OrderStatus`, `PaymentStatus`, `FulfillmentStatus`, `validate_order_transition`, `compute_line_pricing_minor` (reusing Phase 05 `calculate_item_price_minor`), `compute_order_totals_minor`, `compute_request_fingerprint`, and `generate_order_number`.
- **ORM Models & Migration**: `apps/api/src/menu_it/database/models/ordering.py` and `apps/api/alembic/versions/0016_phase08_ordering.py` creating 12 tenant-isolated tables with composite FKs to `branches` and PostgreSQL `FORCE ROW LEVEL SECURITY`.

### 2. Services & API Endpoints
- **Services** (`apps/api/src/menu_it/services/ordering.py`):
  - `CartService`: guest/customer cart creation, item & customization validation via Phase 05 `validate_selection_count`, quantity updates, and authoritative price preview.
  - `CheckoutService`: checkout validation (branch, active Phase 07 `DiningSession` + `DiningSessionTable` for `DINE_IN`, address for `DELIVERY`) and transactional idempotent order submission (`OrderIdempotencyRecord` with fingerprint conflict detection + `EventOutboxModel` `"order.submitted"`).
  - `OrderLifecycleService`: state-machine-guarded transitions, `OrderStatusHistory`, `OrderModification`, and token-scoped customer-safe `get_tracking` (never exposing `internal_notes`).
- **API Router** (`apps/api/src/menu_it/api/v1/endpoints/ordering.py`, registered in `api/v1/router.py` bringing total v1 routers to 23).

### 3. Frontend Storefront Cart, Tracking & Live Order Board (`apps/web`)
- `apps/web/src/services/ordering-api.ts`
- `apps/web/src/components/public/PublicStorefrontClient.tsx`: "Add to Order" action + Cart & Takeaway Checkout drawer with `Idempotency-Key`.
- `apps/web/src/app/(public)/orders/[orderId]/page.tsx`: Token-authenticated customer order tracking timeline.
- `apps/web/src/app/(dashboard)/orders/page.tsx`: Live Restaurant Order Board with branch/status filters and one-click kitchen/fulfilment transitions.
