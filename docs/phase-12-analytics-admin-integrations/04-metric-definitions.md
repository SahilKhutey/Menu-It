# Phase 12 — Formal Metric Definitions (`P12-00` / `P12-02` – `P12-06`)

All financial amounts are stored in minor units (`BigInteger`) and grouped by `currency_code`.

- **Gross Order Value**: Sum of `total_minor` for qualifying orders (`order_status == 'COMPLETED'` by default, or policy-specified eligible statuses) before refunds.
- **Discount Total**: Sum of `discount_minor` applied on qualifying orders.
- **Tax Total**: Sum of `tax_minor` on qualifying orders (tracked separately from net product sales).
- **Confirmed Refund Total**: Sum of confirmed `Refund.amount_minor` (`status == 'SUCCEEDED'`) from Phase 09, not merely requested refunds.
- **Captured Payments**: Sum of successfully captured `PaymentTransaction` + confirmed `CashCollection` amounts from Phase 09.
- **Net Sales (Business Reporting)**: `Gross Order Value - Discount Total - Confirmed Refund Total` (documented per currency; distinct from statutory accounting revenue).
- **Average Order Value (AOV)**: `Qualifying Gross Order Value / Qualifying Order Count` (`0` when order count is `0`).
- **Net Settlement**: `Gross Settled Transactions - Refunds - Provider Fees - Adjustments` sourced from Phase 09 `ReconciliationRun` / `ReconciliationItem`.
- **Order Completion Rate**: `(Completed Orders / Eligible Submitted Orders) * 100`.
- **Order Cancellation Rate**: `(Cancelled Orders / Eligible Submitted Orders) * 100`.
- **Preparation Time**: `ready_at - preparation_started_at` (reported with average, P50, and P95).
- **Customer Repeat Rate**: `(Customers with 2+ qualifying orders / Customers with 1+ qualifying orders) * 100`.
- **MRR (Monthly Recurring Revenue)**: Normalized monthly value of active/trial-converted `Subscription` records using `SubscriptionPlan.price_minor` (`YEARLY / 12`, `MONTHLY * 1`), grouped by `currency_code`.
