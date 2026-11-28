# Phase 12 — Data-Source Ownership Register (`P12-00`)

| Data Domain | Authoritative Source | Phase 12 Responsibility |
| :--- | :--- | :--- |
| **Gross Orders & Item Snapshots** | Phase 08 (`orders`, `order_items`, `order_price_breakdowns`) | Aggregate qualifying order totals, channel splits, discounts, and historical product/price snapshots. |
| **Captured Payments & Cash** | Phase 09 (`payment_transactions`, `cash_collections`) | Report actual collected funds separately from gross order totals. |
| **Refunds & Settlements** | Phase 09 (`refunds`, `reconciliation_runs`, `reconciliation_items`) | Compute confirmed refunds, provider fees, and net settlements. |
| **Preparation & Fulfillment Timings** | Phase 10 (`kitchen_tickets`, `kitchen_ticket_items`) & Phase 08 (`orders`) | Measure acceptance-to-ready and fulfillment durations (averages + percentiles). |
| **Tenant, Restaurant & Branch** | Phase 03 (`organizations`, `restaurants`, `branches`) | Enforce tenant/branch authorization and restaurant-local timezone boundaries. |
| **Subscriptions & Entitlements** | Phase 09 (`subscription_plans`, `subscriptions`, `subscription_invoices`) & `EntitlementService` | Compute MRR/ARR/churn and enforce server-side atomic limits. |
| **Customer Activity & Engagement** | Phase 08 (`orders.customer_id`) & Phase 11 (when implemented) | Pseudonymous `customer_key` cohort retention and repeat-rate metrics with privacy thresholds. |
| **Audit Logs** | FCD-04 `organization_audit_events` & FCD-11 `security_audit_events` | Append-only audit querying, redaction, and administrative change history. |
