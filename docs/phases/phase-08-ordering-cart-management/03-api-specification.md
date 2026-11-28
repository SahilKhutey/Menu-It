# Phase 08 API Specification & Permissions

## RBAC Permissions (Extending `Permission`)
- `order:accept`, `order:reject`, `order:prepare`, `order:ready`, `order:serve`, `order:dispatch`, `order:complete`, `order:modify`, `order:history_read` (alongside existing `order:read`, `order:create`, `order:update`, `order:cancel`).

## Customer & Public Ordering Endpoints
- `POST /api/v1/carts` — Create or retrieve active cart (returns opaque `guest_token` for guest carts)
- `GET /api/v1/carts/{cart_id}` — Get active cart with authoritative price preview
- `POST /api/v1/carts/{cart_id}/items` — Add product + validated variants/add-ons
- `PATCH /api/v1/carts/{cart_id}/items/{item_id}` — Update item quantity
- `DELETE /api/v1/carts/{cart_id}/items/{item_id}` — Remove item
- `DELETE /api/v1/carts/{cart_id}/items` — Clear cart
- `POST /api/v1/checkout/validate` — Revalidate availability, customizations & authoritative prices
- `POST /api/v1/checkout/submit` — Idempotent (`Idempotency-Key` header) transactional order creation
- `GET /api/v1/orders/{order_id}/tracking` — Customer/guest-token-authorized tracking timeline (no internal notes)
- `GET /api/v1/customers/me/orders` & `POST /api/v1/customers/me/orders/{order_id}/reorder`

## Restaurant Operations Endpoints (Branch-Scoped)
- `GET /api/v1/restaurant/orders` & `GET /api/v1/restaurant/orders/{order_id}`
- `POST /api/v1/restaurant/orders/{order_id}/accept` | `reject` | `prepare` | `ready` | `serve` | `dispatch` | `complete` | `cancel`
- `POST /api/v1/restaurant/orders/{order_id}/modifications` & `POST .../approve`
