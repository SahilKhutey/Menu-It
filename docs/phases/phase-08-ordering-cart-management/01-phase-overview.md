# P08-00 Foundation Audit & Phase Overview

**Audit Date:** 2026-11-28  
**Branch:** `develop` (`9d8917f`)

---

## 1. Entity & Service Reuse Matrix (`P08-A01` – `P08-A12`)

| Audit ID | Area | Existing Authoritative Component | Phase 08 Reuse Strategy |
| --- | --- | --- | --- |
| `P08-A01` | Menu Products | `MenuProduct`, `MenuCategory`, `Menu` (`database/models/menu.py`) | Authoritative product catalog, `base_price_minor`, `currency_code`, `tax_rate_bps`, `price_display_mode`, `manual_availability`, `stock_mode`/`stock_quantity` |
| `P08-A02` | Variants & Add-ons | `ProductVariantGroup`, `ProductVariantOption`, `ProductAddonGroup`, `ProductAddonOption` | Authoritative customization options; `validate_selection_count()` enforces min/max/required rules |
| `P08-A03` | Pricing & Tax | `calculate_item_price_minor()` (`domain/menu_management/rules.py`) | Authoritative integer minor-unit + `Decimal(ROUND_HALF_UP)` tax-inclusive/exclusive calculation; Phase 08 aggregates line items + fees/discounts |
| `P08-A04` | Availability | `MenuProduct.status`, `manual_availability`, `Menu.published_version_id` | Checked at cart add-to-cart and re-validated inside checkout transaction |
| `P08-A05` | Customer & Guest Identity | Phase 02 `User` (`users.id`) + opaque SHA-256-hashed `guest_session_token` | Authenticated customer orders use `customer_id`; guest carts/orders use opaque token + `tracking_token` |
| `P08-A06` | Branch & Service Config | `Branch`, `BranchServiceConfiguration` (`dine_in`, `takeaway`, `delivery`) | Composite `(organization_id, restaurant_id, branch_id)` FK + branch service eligibility check |
| `P08-A07` | Dining Sessions | `DiningSession`, `DiningSessionTable`, `DiningTable` (`table_operations.py`) | Dine-in orders require active `DiningSession` + associated `DiningTable` in the same branch |
| `P08-A08` | Public QR Context | `/r/{slug}/t/{token}` (`TableQRAssignment`) | Establishes branch & table context for customer storefront without granting session mutation |
| `P08-A09` | Notifications | FCD-09 `NotificationService` (non-blocking) | Order submission/status changes never roll back on notification failure |
| `P08-A10` | Events & Idempotency | `EventOutboxModel` (`platform/events`) | Transactional outbox events (`order.submitted`, `order.accepted`, `order.ready`, etc.) + `order_idempotency_records` |
| `P08-A11` | Migrations | Head: `0015_phase07_table_operations` | Next migration: `0016_phase08_ordering` with `FORCE ROW LEVEL SECURITY` |
| `P08-A12` | Existing Cart/Order Code | None found (`navigation.config.ts` has `/orders` link without page/API) | Clean greenfield implementation on top of Phases 02–07 |
