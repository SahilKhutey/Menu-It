# P13-03-08 — Payment & Financial QA Validation Report

- **Authoritative Financial Suite**: `apps/api/tests/unit/test_phase09_payments_billing.py` + `test_phase12_analytics_admin.py` + `test_phase13_production_readiness.py`.
- **Verified Invariants**:
  - Server-authoritative integer minor-unit totals (`grand_total_minor`, `discount_minor`, `tax_minor`, `refunded_minor`), grouped strictly by `currency_code`.
  - Payment intents, cash collections, refunds, and append-only ledger entries remain separated from order fulfillment and SaaS subscriptions.
  - Webhook signature verification (`verify_webhook_signature`) enforces constant-time HMAC-SHA256 comparison and timestamp replay tolerance.
  - Partial refunds subtract cleanly from `Net Sales = Gross - Discounts - Confirmed Refunds`.
