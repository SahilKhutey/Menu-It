# Phase 12 — Foundation Audit (`P12-00`)

**Status:** Completed (Repository & Architecture Audit)  
**Latest Migration Verified:** `0018_phase10_kitchen_fulfillment` (`0019_phase11_customer_experience` pending Phase 11)

## 1. Purpose
Before creating analytics migrations or platform-admin endpoints, this audit maps every Phase 12 domain (Business Intelligence, Platform Administration, Integrations, Webhooks, Exports, Audit & Compliance) onto existing Menu-It modules so Phase 12 reads authoritative records without duplicating transactional ownership.

## 2. Repository Audit Findings

| Area | Verified Existing Files & Models | Authoritative Ownership & Phase 12 Integration |
| :--- | :--- | :--- |
| **Orders & Snapshots (Phase 08)** | `database/models/ordering.py` (`Order`, `OrderItem`, `OrderItemCustomization`, `OrderPriceBreakdown`, `OrderFulfillmentDetail`), `services/ordering.py` | Authoritative source for order counts, lifecycle timestamps (`submitted_at`, `accepted_at`, `completed_at`, `cancelled_at`), `currency_code`, `grand_total_minor`, `discount_minor`, `tax_minor`, and immutable item snapshots (`product_name`, `sku_snapshot`, `final_unit_price_minor`). |
| **Payments, Refunds & Settlements (Phase 09)** | `database/models/payments.py` (`PaymentIntent`, `PaymentTransaction`, `CashCollection`, `Refund`, `Invoice`, `LedgerEntry`, `ReconciliationRun`, `ReconciliationItem`), `services/payments.py` | Authoritative source for captured payments, cash collections, confirmed refunds, and provider settlement reconciliation. Phase 12 sales analytics separates gross order value from captured payments and refunds. |
| **Tenants, Branches & Config (Phase 03/04)** | `organization.py`, `restaurant.py`, `branch.py`, `restaurant_configuration.py`, `services/entitlement_service.py` | Authoritative tenant/restaurant/branch hierarchy, restaurant-local timezones, and per-organization entitlement enforcement (`EntitlementService`). |
| **Subscriptions & Billing (Phase 09)** | `database/models/payments.py` (`SubscriptionPlan`, `Subscription`, `SubscriptionInvoice`), `services/billing.py`, `api/v1/endpoints/billing.py` | **Already implemented.** Phase 12 Platform Admin subscription oversight (`P12-08`) will read and administer `SubscriptionPlan`, `Subscription`, `SubscriptionInvoice`, and `EntitlementService` rather than creating a competing subscription engine. |
| **Platform Admin & RBAC (Phase 02)** | `database/models/platform.py` (`PlatformMembership`, `PlatformRole`: `PLATFORM_ADMIN`, `PLATFORM_SUPPORT`, `PLATFORM_OPERATOR`), `authorization/policies.py` | Authoritative platform-level identity separation from tenant memberships. Phase 12 `/platform-admin/*` routes will enforce `PlatformRole` authorization. |
| **Kitchen & Fulfillment (Phase 10)** | `database/models/kitchen.py`, `services/kitchen.py` | Authoritative preparation start, ready, and handoff timestamps for `P12-04` preparation-time percentiles. |
| **Customers & Engagement (Phase 11)** | `docs/phase-11-customer-experience/` (P11-00 audit completed; `0019_phase11_customer_experience` pending) | `P12-06` Customer Analytics will consume `Order.customer_id` / pseudonymous guest keys immediately and integrate Phase 11 loyalty/review/engagement tables once Phase 11 is migrated. |
| **Events, Jobs & Notifications (FCD-09 / FCD-10)** | `event_outbox.py` (`EventOutboxModel`), `background_job.py`, `dead_letter_job.py`, `notification.py`, `api/v1/endpoints/internal_jobs.py` | Authoritative transactional outbox and background job infrastructure for analytics projections, webhook dispatch, and async report export generation. |
| **Health & Metrics (FCD-02 / FCD-07)** | `api/v1/endpoints/health.py` (`/health`, `/health/live`, `/health/ready`, `/health/platform`), `metrics.py` | Existing health probes and metrics endpoint; `P12-09` extends these with `/health/dependencies`, tenant usage metering (`tenant_usage_records`), and incident views. |
| **Audit Trails (FCD-04 / FCD-11)** | `database/models/audit.py` (`OrganizationAuditEvent`), `database/models/security_audit.py` (`SecurityAuditEventModel`) | Append-only org-scoped and security-scoped audit tables already exist. `P12-13` extends/unifies administrative audit querying, change-diff tracking, and compliance data requests without bypassing existing audit writers. |
| **Frontend Shell** | `apps/web/src/app/(dashboard)/analytics/page.tsx` (placeholder `EmptyState`), `(dashboard)/billing/page.tsx`, `(dashboard)/finance/page.tsx` | `/analytics` will host the Restaurant BI Dashboard (`P12-01`–`P12-06`, exports, webhooks, integrations); a dedicated `/platform-admin/*` route group will isolate Super-Admin (`P12-07`–`P12-09`, `P12-13`). |

## 3. Gap Analysis (New Modules Needed for Phase 12)
- **Analytics Projections**: `fact_sales`, `fact_product_sales`, `fact_orders`, `fact_customer_activity`, `customer_cohort_aggregates`.
- **Platform Monitoring & Metering**: `tenant_usage_records` (with idempotency/dedup keys) and `platform_incidents`.
- **Integration Framework**: `integration_providers`, `tenant_integrations`, `integration_sync_jobs`, `integration_sync_logs`, plus `IntegrationAdapter` & `AdapterRegistry`.
- **Outbound Webhook Subsystem**: `webhook_endpoints`, `webhook_endpoint_events`, `webhook_deliveries`, `webhook_delivery_attempts` with HMAC-SHA256 signing, SSRF URL/IP validation, bounded retries, and replay.
- **Export & Reporting**: `report_export_jobs`, `report_export_audit` with CSV formula-injection escaping, XLSX/PDF generation, private storage, and expiring authenticated downloads.
- **Compliance & Audit Extensions**: `audit_event_changes`, `compliance_data_requests`, and retention policy tracking.
