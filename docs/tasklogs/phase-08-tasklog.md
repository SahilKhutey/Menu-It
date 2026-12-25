# Phase 08 Task Log — Ordering & Cart Management

| ID | Task | Status | Notes |
| --- | --- | --- | --- |
| P08-00 | Foundation Audit | Done | Audited Phase 05 pricing/catalog, Phase 07 sessions, FCD-09/10 |
| P08-01 | Customer Cart | Done | `customer_carts`, `cart_items`, `CartService`, guest token hash |
| P08-02 | Product Customization | Done | Reused Phase 05 `validate_selection_count` & `cart_item_customizations` |
| P08-03 | Cart & Order Pricing | Done | Reused `calculate_item_price_minor` + minor-unit order totals |
| P08-04 | Order Creation | Done | Immutable `orders`, `order_items`, `order_price_breakdowns`, outbox event |
| P08-05 | Order Validation | Done | `CheckoutService.validate_checkout` revalidates live catalog & session |
| P08-06 | Order Types | Done | `DINE_IN` (Phase 07 session), `TAKEAWAY` (pickup ref), `DELIVERY` (address snapshot) |
| P08-07 | Order Status Lifecycle | Done | `OrderLifecycleService` + `order_status_history` + `/orders` Live Order Board |
| P08-08 | Order Modifications | Done | `order_modifications` preserving original item/total snapshots |
| P08-09 | Customer Checkout | Done | Storefront cart drawer + `POST /checkout/submit` |
| P08-10 | Order Tracking | Done | Token-scoped `GET /orders/{id}/tracking` + `/orders/[orderId]` page |
| P08-11 | Order History | Done | Branch-scoped `GET /restaurant/orders` + detail endpoints |
| P08-12 | Idempotency | Done | `order_idempotency_records` with SHA-256 key & request fingerprint |
