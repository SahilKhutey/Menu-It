# P13-02-00 — Business Integration Discovery & Ownership Register

**Branch:** `develop` (`dc09cfe`)  
**Status:** Verified against active `apps/api`, `apps/web`, and `apps/admin` runtime (Migrations `0001`–`0020`).

## 1. Existing Module Map & Integration Decisions

| Work Package | Authoritative Active Backend (`apps/api`) | Authoritative Active Frontend (`apps/web` / `apps/admin`) | Decision | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **P13-02-01 Menu Catalog** | `database/models/menu.py`, `services/menu_management.py`, `endpoints/menus.py` | `apps/web/src/app/(dashboard)/menus/` | **Reuse** (Phase 05) | `test_phase05_menu_domain.py` PASSED |
| **P13-02-02 Customization** | `ProductVariantGroup/Option`, `ProductAddonGroup/Option` in `menu.py` | `menus/[menuId]/page.tsx`, `r/[slug]/page.tsx` | **Reuse** (Phase 05) | `test_phase05_menu_domain.py` PASSED |
| **P13-02-03 Pricing & Availability** | `domain/menu_management/rules.py`, `services/ordering.py` | Server-authoritative cart/checkout | **Reuse** (Phase 05/08) | `test_phase08_ordering.py` PASSED |
| **P13-02-04 Publication & QR** | `services/publishing.py`, `endpoints/publishing.py` | `publishing/`, `r/[slug]/`, `r/[slug]/t/[token]/` | **Reuse** (Phase 06/07) | `test_phase06_publishing.py` PASSED |
| **P13-02-05 Cart & Ordering** | `database/models/ordering.py`, `services/ordering.py`, `endpoints/ordering.py` | `orders/`, `(public)/orders/[orderId]/` | **Reuse** (Phase 08) | `test_phase08_ordering.py` PASSED |
| **P13-02-06 Payments & Finance** | `database/models/payments.py`, `services/payments.py`, `endpoints/payments.py`, `billing.py` | `(dashboard)/finance/`, `(dashboard)/billing/` | **Reuse** (Phase 09) | `test_phase09_payments_billing.py` PASSED |
| **P13-02-07 Kitchen & Fulfillment** | `database/models/kitchen.py`, `services/kitchen.py`, `endpoints/kitchen.py` | `(dashboard)/kitchen/`, `kitchen/stations/` | **Reuse** (Phase 10) | `test_phase10_kitchen.py` PASSED |
| **P13-02-08 Customer Engagement** | `database/models/customer_experience.py`, `services/customer_experience.py`, `endpoints/customer_experience.py` | `(dashboard)/customers/`, `(public)/account/` | **Reuse** (Phase 11) | `test_phase11_customer_experience.py` PASSED |
| **P13-02-09 Analytics & Admin** | `database/models/analytics_admin.py`, `services/analytics_admin.py`, `endpoints/analytics_admin.py` | `(dashboard)/analytics/`, `platform-admin/`, `apps/admin` | **Reuse** (Phase 12) | `test_phase12_analytics_admin.py` PASSED |
| **P13-02-10 Cross-Phase E2E** | `tests/unit/test_phase13_production_readiness.py` | `pnpm validate` (`@menu-it/web` + `@menu-it/admin`) | **Verified** | `test_phase13_production_readiness.py` PASSED |

Legacy directories (`backend/`, `frontend/`) are marked **Retire** (superseded by `apps/*`).
