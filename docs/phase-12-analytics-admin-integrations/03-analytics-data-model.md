# Phase 12 — Analytics & Administration Data Model

All tables use UUID primary keys, UTC timestamps, and tenant foreign keys where scoped. Multi-currency financial metrics are always grouped by `currency_code` (never summed across currencies).

1. **Analytics Projections**:
   - `fact_sales`: `organization_id`, `restaurant_id`, `branch_id`, `order_id` (unique), `order_date`, `business_date`, `order_type`, `order_status`, `currency_code`, `subtotal_minor`, `discount_minor`, `tax_minor`, `delivery_fee_minor`, `total_minor`, `refunded_minor`, `source_version`.
   - `fact_product_sales`: `organization_id`, `restaurant_id`, `branch_id`, `order_id`, `order_item_id` (unique), `product_id`, `product_name_snapshot`, `category_id_snapshot`, `quantity`, `unit_price_minor`, `gross_minor`, `discount_minor`, `refunded_minor`, `net_minor`, `currency_code`, `business_date`.
   - `fact_orders`: `organization_id`, `restaurant_id`, `branch_id`, `order_id` (unique), `customer_id`, `order_type`, `order_status`, `payment_status`, `submitted_at`, `accepted_at`, `preparation_started_at`, `ready_at`, `fulfilled_at`, `business_date`, `currency_code`, `total_minor`, `source_version`.
   - `fact_customer_activity` & `customer_cohort_aggregates`: pseudonymous `customer_key`, `activity_type`, `activity_date`, `order_id`, `order_value_minor`, `currency_code`, `source_event_id` (unique).
2. **Monitoring & Metering**:
   - `tenant_usage_records`: `organization_id`, `metric_key`, `usage_value`, `period_start`, `period_end`, `source`, `dedup_key` (unique).
   - `platform_incidents`: `title`, `severity`, `status`, `component`, `summary`, `opened_by`, `resolved_at`.
3. **Integrations & Webhooks**:
   - `integration_providers`, `tenant_integrations`, `integration_sync_jobs`, `integration_sync_logs`.
   - `webhook_endpoints`, `webhook_endpoint_events`, `webhook_deliveries`, `webhook_delivery_attempts`.
4. **Exports & Compliance**:
   - `report_export_jobs`, `report_export_audit`.
   - `audit_event_changes`, `compliance_data_requests`.
