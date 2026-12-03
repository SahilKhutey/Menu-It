# P13-11-13 Financial Reconciliation

## Recovery Invariants
- `Captured <= Authorized`
- `Refunded <= Captured`
- `Net collected = Captured - Refunded`

## Reconciliation Workflow
1. Identify the recovery time window between backup timestamp and incident time.
2. Fetch external payment-provider records (captures, refunds, reversals).
3. Compare provider transaction IDs against restored PostgreSQL ledger rows.
4. Resolve missing captures/refunds through controlled idempotent operations; never issue a duplicate charge for a `pending` restored record without checking the provider first.
