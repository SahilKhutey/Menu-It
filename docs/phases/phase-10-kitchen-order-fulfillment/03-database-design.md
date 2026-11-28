# Phase 10 Database Design (`0018_phase10_kitchen_fulfillment`)

**Down Revision:** `0017_phase09_payments_billing`  
**Revision:** `0018_phase10_kitchen_fulfillment`

## Tables (9 Tenant-Scoped Tables)
1. `kitchen_configurations` — `UNIQUE(branch_id)`, `is_enabled`, `default_priority`, `queue_strategy`, `default_preparation_buffer_seconds`
2. `kitchen_stations` — `UNIQUE(branch_id, code)`, `station_type`, `display_order`, `is_active`
3. `kitchen_station_routes` — maps `category_id` or `product_id` -> `station_id` + `default_prep_seconds`
4. `kitchen_tickets` — `UNIQUE(order_id)`, `UNIQUE(branch_id, ticket_number)`, `status`, `priority`, `estimated_ready_at`, `version`
5. `kitchen_ticket_items` — `ticket_id`, `order_item_id`, `product_name_snapshot`, `modifiers_snapshot`, `special_instructions`, `quantity`, `completed_quantity`, `status`, `station_id`, `preparation_seconds`, `version`
6. `kitchen_staff_assignments` — `staff_user_id`, `station_id` / `ticket_id` / `ticket_item_id`, `assignment_type`, `status`
7. `kitchen_status_history` — immutable audit log (`resource_type`, `resource_id`, `previous_status`, `new_status`, `actor_user_id`, `reason`)
8. `kitchen_fulfillment_records` — `UNIQUE(order_id, fulfillment_type)`, `handed_over_by`, `handoff_reference`, `status`
9. `kitchen_event_inbox` — `UNIQUE(source, event_id)` for idempotent order-to-kitchen ingestion

All 9 tables enforce `organization_id` + PostgreSQL `FORCE ROW LEVEL SECURITY`.
