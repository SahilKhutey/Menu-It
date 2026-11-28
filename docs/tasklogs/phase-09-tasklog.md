# Phase 09 Task Log — Payments, Billing & Transactions

| ID | Task | Status | Notes |
| --- | --- | --- | --- |
| P09-00 | Foundation Audit | Done | Audited Orders (Phase 08), Entitlements (Phase 03), RBAC, Outbox |
| P09-01 | Payment Architecture | Done | Provider-neutral `PaymentProvider` protocol & `PaymentIntentStatus` |
| P09-02 | Gateway Adapter | Done | `RazorpaySandboxAdapter` & `CashAdapter` |
| P09-03 | Online Payments | Done | `POST /orders/{id}/payments` with `Idempotency-Key` |
| P09-04 | Cash Payments | Done | `CashCollection` + `POST /restaurant/orders/{id}/cash-collection` |
| P09-05 | Webhook Verification | Done | HMAC-SHA256 constant-time check, deduplication & mismatch quarantine |
| P09-06 | Refund Management | Done | `RefundService` with balance check, approval & ledger reversal |
| P09-07 | Invoice Generation | Done | Immutable `Invoice` snapshots + `POST /restaurant/orders/{id}/invoice` |
| P09-08 | Tax Engine | Done | Versioned `TaxRule` + integer basis-point `calculate_tax_minor` |
| P09-09 | Financial Ledger | Done | Balanced double-entry `LedgerTransaction` & `LedgerEntry` |
| P09-10 | Reconciliation | Done | `ReconciliationRun` & `ReconciliationItem` matching & exceptions |
| P09-11 | SaaS Subscriptions | Done | `SubscriptionPlan`, `Subscription`, `SubscriptionInvoice` + `EntitlementService` sync |
| P09-12 | Financial Reporting | Done | `GET /restaurant/finance/summary` + `/finance` & `/billing` UIs |
