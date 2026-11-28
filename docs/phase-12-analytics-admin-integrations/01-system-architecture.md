# Phase 12 — System Architecture (`P12-01` – `P12-13`)

## 1. Three Architectural Domains
1. **Business Intelligence (`P12-01` – `P12-06`)**:
   - Restaurant Overview Dashboard, Sales Analytics, Product Analytics, Order Analytics, Branch Comparison, and Customer Retention/Cohorts.
   - Read-optimized reporting layer fed from authoritative Phase 03/05/08/09/10/11 records and FCD-10 outbox events.
2. **Platform Administration (`P12-07` – `P12-09`)**:
   - Isolated `/platform-admin/*` control center guarded by `PlatformMembership` (`PlatformRole`).
   - Tenant lifecycle oversight (suspend/reactivate with mandatory reason & audit), SaaS subscription administration (integrating Phase 09 `SubscriptionPlan` / `Subscription` / `SubscriptionInvoice` & `EntitlementService`), deduplicated tenant usage metering, and platform health/incidents.
3. **Integrations, Webhooks, Exports & Governance (`P12-10` – `P12-13`)**:
   - Allowlisted `AdapterRegistry` + `IntegrationAdapter` contract with encrypted credential references (never exposed in API responses or logs).
   - Reliable at-least-once outbound `webhook_deliveries` from `EventOutboxModel` with HMAC-SHA256 `v1=` signatures, SSRF destination protection, exponential backoff, dead-lettering, and manual replay.
   - Asynchronous CSV/XLSX/PDF report exports via FCD-10 jobs with formula-injection neutralization and expiring download links.
   - Centralized audit trail (`SecurityAuditEventModel` + `OrganizationAuditEvent` + `audit_event_changes`) and compliance data-request tracking.
