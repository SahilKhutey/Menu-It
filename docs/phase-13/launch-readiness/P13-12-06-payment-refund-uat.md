# P13-12-06 Payment & Refund UAT

- **Financial Invariants**: `Captured <= Authorized`, `Refunded <= Captured`, `Net Collected = Captured - Refunded`.
- **Verification**: `test_phase09_payments_billing.py` verifies payment intent, capture, refund, and ledger invariants. Live provider webhook signature verification and sandbox reconciliation must be signed off before enabling live payments in the pilot.
