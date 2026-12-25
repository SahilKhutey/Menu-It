# Phase 09 API Specification & Permissions

## Permissions (Extending `Permission`)
- `payment:read`, `payment:create`, `payment:verify`
- `payment:cash_collect`, `payment:cash_read`, `payment:cash_reconcile`
- `refund:request`, `refund:approve`, `refund:read`
- `invoice:read`, `invoice:create`
- `finance:read`, `finance:reconcile`
- Existing `billing:read`, `billing:manage`

## Endpoints
- **Customer & Order Payments**:
  - `POST /api/v1/orders/{order_id}/payments` (requires `Idempotency-Key`)
  - `GET /api/v1/payments/{payment_id}`
  - `POST /api/v1/payments/{payment_id}/verify`
  - `POST /api/v1/payments/{payment_id}/cancel`
- **Signed Provider Webhooks**:
  - `POST /api/v1/webhooks/payments/{provider}` (HMAC-SHA256 constant-time signature verification + raw body + event deduplication)
- **Restaurant Cash, Refunds, Invoices, Tax, Ledger & Reconciliation**:
  - `POST /api/v1/restaurant/orders/{order_id}/cash-collection`
  - `POST /api/v1/restaurant/payments/{payment_id}/refunds`
  - `GET /api/v1/restaurant/refunds`
  - `POST /api/v1/restaurant/refunds/{refund_id}/approve` | `reject`
  - `GET /api/v1/restaurant/tax-rules` | `POST /api/v1/restaurant/tax-rules`
  - `POST /api/v1/restaurant/orders/{order_id}/invoice` | `GET /api/v1/restaurant/invoices`
  - `GET /api/v1/restaurant/finance/summary`
  - `GET /api/v1/restaurant/finance/ledger`
  - `POST /api/v1/restaurant/finance/reconciliation` | `GET /api/v1/restaurant/finance/reconciliation`
- **SaaS Subscription Billing**:
  - `GET /api/v1/billing/plans`
  - `GET /api/v1/billing/subscription` | `POST /api/v1/billing/subscription` | `POST /api/v1/billing/subscription/cancel`
  - `GET /api/v1/billing/invoices`
