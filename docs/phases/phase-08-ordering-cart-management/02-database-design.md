# Phase 08 Database Design (`0016_phase08_ordering`)

**Down Revision:** `0015_phase07_table_operations`  
**Revision:** `0016_phase08_ordering`

## Tables (12 Tenant-Scoped Tables)
1. `customer_carts` — `(organization_id, restaurant_id, branch_id)` composite FK to `branches`; `customer_id` / `guest_session_hash`, `cart_status` (`ACTIVE`, `CHECKOUT`, `CONVERTED`, `ABANDONED`, `EXPIRED`), `currency_code`, `converted_order_id`, `version`.
2. `cart_items` — FK to `customer_carts`; `product_id`, `product_name_snapshot`, `quantity`, `special_instructions`.
3. `cart_item_customizations` — FK to `cart_items`; `customization_type` (`VARIANT` | `ADDON`), `source_option_id`, `option_name_snapshot`, `quantity`.
4. `orders` — `UNIQUE(branch_id, order_number)`; `order_type` (`DINE_IN` | `TAKEAWAY` | `DELIVERY`), separate `order_status`, `payment_status`, `fulfillment_status`, integer minor currency totals, `table_id`, `dining_session_id`, `tracking_token_hash`, `version`.
5. `order_items` — immutable product & price snapshots (`base_unit_price_minor`, `customization_total_minor`, `final_unit_price_minor`, `line_subtotal_minor`, `tax_amount_minor`).
6. `order_item_customizations` — immutable variant/add-on price snapshots.
7. `order_price_breakdowns` — itemized tax, discount, service charge, packaging, and delivery fee breakdown.
8. `order_fulfillment_details` — dine-in/takeaway/delivery scheduling, `pickup_reference`, `fulfillment_status`.
9. `order_delivery_addresses` — immutable delivery destination snapshot (`UNIQUE(order_id)`).
10. `order_status_history` — immutable status transition audit (`previous_status`, `new_status`, `actor_id`, `actor_type`, `reason`).
11. `order_modifications` — controlled post-submission modifications & adjustments (`previous_total_minor`, `new_total_minor`, `adjustment_total_minor`, `status`).
12. `order_idempotency_records` — `UNIQUE(branch_id, idempotency_key_hash)`, `request_fingerprint`, `response_snapshot`, `expires_at`.

All tables carry `organization_id` and enable PostgreSQL `FORCE ROW LEVEL SECURITY`.
