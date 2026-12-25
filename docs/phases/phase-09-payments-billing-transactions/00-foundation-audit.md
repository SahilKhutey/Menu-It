# P09-00 Foundation Audit

**Audit Date:** 2026-11-28  
**Branch:** `develop` (`0636586`)  
**Migration Head:** `0016_phase08_ordering`

---

## 1. Existing Component Reuse Matrix

| Existing Component | Location | Phase 09 Integration |
| --- | --- | --- |
| Phase 02 RBAC & Permissions | `authorization/permissions.py`, `policies.py` | Extend `Permission` with `payment:*`, `refund:*`, `invoice:*`, `finance:*`, `billing:*` (`BILLING_READ`, `BILLING_MANAGE` already exist) |
| Phase 03 Organization & Branch | `Organization`, `Restaurant`, `Branch` (`uq_branch_org_restaurant_id`) | Tenant-scoped composite FKs and PostgreSQL `FORCE ROW LEVEL SECURITY` |
| Phase 03 `EntitlementService` | `services/entitlement_service.py` | Sync active SaaS `Subscription` plan entitlements with `OrganizationSettings` |
| Phase 04 Configuration | `BranchConfiguration`, `LocalizationConfig` | Currency, branch legal/tax details |
| Phase 05 Pricing & Tax | `calculate_item_price_minor()` (`domain/menu_management/rules.py`) | Reference minor-unit & `ROUND_HALF_UP` conventions; Phase 09 adds versioned `tax_rules` + `tax_calculations` |
| Phase 08 Orders | `Order` (`orders.id`, `payment_status`, `grand_total_minor`, `currency_code`) | Authoritative payable amount derived from `Order.grand_total_minor`; payment webhook updates `Order.payment_status` without touching `order_status` |
| FCD-10 Outbox | `EventOutboxModel` | Transactional financial events (`payment.succeeded`, `cash.collection_confirmed`, `refund.succeeded`, `invoice.issued`, `subscription.activated`) |

---

## 2. Database Gap Analysis
Zero payment, refund, invoice, ledger, reconciliation, or subscription tables exist in `0001`–`0016`.  
Migration `0017_phase09_payments_billing` will add the provider-neutral payment, cash, refund, tax, invoice, double-entry ledger, reconciliation, SaaS subscription, and payment idempotency tables.
