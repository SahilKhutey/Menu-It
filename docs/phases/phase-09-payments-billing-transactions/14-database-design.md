# Phase 09 Database Design (`0017_phase09_payments_billing`)

**Down Revision:** `0016_phase08_ordering`  
**Revision:** `0017_phase09_payments_billing`

## Tables
1. `payment_intents` — order payment request (`order_id`, `amount_minor`, `captured_amount_minor`, `currency_code`, `status`, `provider`, `provider_order_id`, `version`)
2. `payment_attempts` — individual payment attempts (`payment_intent_id`, `provider`, `method`, `provider_payment_id`, `status`)
3. `payment_transactions` — confirmed provider transactions (`payment_intent_id`, `provider_transaction_id`, `amount_minor`, `currency_code`, `transaction_type`)
4. `payment_events` — deduplicated webhook events (`provider`, `provider_event_id`, `event_type`, `payload_json`, `processed_at`)
5. `cash_collections` — counter / dine-in / COD cash collection records (`order_id`, `payment_intent_id`, `cashier_user_id`, `amount_minor`, `collection_reference`)
6. `refunds` — refund requests & approvals (`payment_intent_id`, `amount_minor`, `reason`, `status`, `requested_by`, `approved_by`, `provider_refund_id`)
7. `tax_rules` — versioned branch/org tax rules (`tax_name`, `tax_code`, `rate_basis_points`, `calculation_method`, `is_active`)
8. `invoices` — immutable issued restaurant & credit-note documents (`invoice_number`, `invoice_type`, `subtotal_minor`, `tax_total_minor`, `grand_total_minor`, `snapshot_json`)
9. `ledger_accounts` & `ledger_transactions` & `ledger_entries` — balanced double-entry accounting (`SUM(debit_minor) == SUM(credit_minor)`, unique `transaction_reference`)
10. `reconciliation_runs` & `reconciliation_items` — provider-to-internal matching & exception tracking
11. `subscription_plans`, `subscriptions`, `subscription_invoices` — Menu-It SaaS billing separated from restaurant customer orders
12. `payment_idempotency_records` — duplicate-operation protection (`UNIQUE(scope, idempotency_key_hash)`)

All tenant-owned tables enforce `organization_id` + PostgreSQL `FORCE ROW LEVEL SECURITY`.
