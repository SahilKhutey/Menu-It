# Phase 11 — Customer Data Model (`0019_phase11_customer_experience`)

All tables use UUID primary keys, UTC timestamps (`TimestampMixin`), and tenant foreign keys where applicable.

## 1. Customer Profile, Addresses & Consents
- `customer_profiles`: `id`, `user_id` (unique FK -> `users.id`), `preferred_channel` (`DINE_IN|TAKEAWAY|DELIVERY`), `dietary_preferences` (JSON list), `allergens` (JSON list), `default_language`, `default_currency`, `birth_month`, `birth_day`, `last_active_at`.
- `customer_addresses`: `id`, `user_id` (FK -> `users.id`), `label` (`Home`, `Work`, etc.), `recipient_name`, `phone_number`, `line1`, `line2`, `city`, `state`, `postal_code`, `country_code`, `delivery_instructions`, `is_default`.
- `customer_consents`: `id`, `user_id` (FK -> `users.id`), `organization_id` (nullable FK -> `organizations.id`), `consent_type` (`MARKETING_EMAIL|MARKETING_SMS|MARKETING_PUSH|TERMS|PRIVACY`), `granted` (bool), `granted_at`, `revoked_at`, `source`.

## 2. Favorites (`customer_favorites`)
- `customer_favorites`: `id`, `user_id` (FK -> `users.id`), `organization_id`, `restaurant_id`, `target_type` (`RESTAURANT|PRODUCT`), `target_id` (UUID), `notes`, unique `(user_id, target_type, target_id)`.

## 3. Reviews & Rating Aggregates
- `reviews`: `id`, `organization_id`, `restaurant_id`, `branch_id` (nullable), `user_id` (FK -> `users.id`), `order_id` (nullable FK -> `orders.id`), `product_id` (nullable UUID), `rating` (1–5), `title`, `comment`, `is_verified_purchase` (bool), `moderation_status` (`PENDING|PUBLISHED|HIDDEN|FLAGGED`), `staff_reply`, `staff_replied_by`, `staff_replied_at`, `helpful_count`.
- `rating_aggregates`: `id`, `organization_id`, `restaurant_id`, `target_type` (`RESTAURANT|PRODUCT`), `target_id`, `review_count`, `average_rating` (Numeric(3,2)), `rating_1_count`..`rating_5_count`, unique `(target_type, target_id)`.

## 4. Loyalty & Rewards Ledger
- `loyalty_programs`: `id`, `organization_id`, `restaurant_id` (unique per restaurant), `name`, `is_active`, `points_per_currency_unit` (Numeric(10,2)), `currency_unit_minor` (BigInteger, e.g., 100), `redemption_value_minor_per_point` (BigInteger), `min_redeem_points`, `expiry_days` (nullable), `tiers_config` (JSON).
- `loyalty_accounts`: `id`, `program_id` (FK -> `loyalty_programs.id`), `organization_id`, `restaurant_id`, `user_id` (FK -> `users.id`), `points_balance` (BigInteger), `lifetime_points_earned` (BigInteger), `tier_name`, unique `(program_id, user_id)`.
- `loyalty_transactions`: `id`, `account_id` (FK -> `loyalty_accounts.id`), `organization_id`, `restaurant_id`, `user_id`, `transaction_type` (`EARN|REDEEM|EXPIRE|ADJUST|CLAWBACK`), `points_delta` (BigInteger), `balance_after` (BigInteger), `order_id` (nullable), `description`, `idempotency_key` (unique nullable), `expires_at`.

## 5. Promotions & Coupons
- `promotions`: `id`, `organization_id`, `restaurant_id`, `code` (unique per restaurant, case-insensitive normalized), `title`, `description`, `discount_type` (`PERCENTAGE|FIXED_MINOR|FREE_DELIVERY`), `discount_value` (BigInteger — bps for percentage or minor units for fixed), `max_discount_minor` (nullable), `min_order_minor` (BigInteger, default 0), `applicable_channels` (JSON list), `max_total_uses` (nullable), `max_uses_per_customer` (default 1), `current_uses` (int, default 0), `starts_at`, `ends_at`, `is_active`.
- `promotion_redemptions`: `id`, `promotion_id` (FK -> `promotions.id`), `organization_id`, `restaurant_id`, `user_id` (nullable), `order_id` (nullable), `discount_applied_minor`, `status` (`RESERVED|REDEEMED|RELEASED`), `redeemed_at`.

## 6. Notification Preferences & Support Tickets
- `notification_preferences`: `id`, `user_id` (unique FK -> `users.id`), `order_updates_in_app`, `order_updates_email`, `order_updates_push`, `promotions_email`, `promotions_push`, `loyalty_updates_in_app`, `quiet_hours_start`, `quiet_hours_end`.
- `support_tickets`: `id`, `organization_id`, `restaurant_id`, `branch_id` (nullable), `user_id` (FK -> `users.id`), `order_id` (nullable), `ticket_number`, `category` (`ORDER_ISSUE|PAYMENT|DELIVERY|QUALITY|LOYALTY|GENERAL`), `priority` (`LOW|NORMAL|HIGH|URGENT`), `status` (`OPEN|IN_PROGRESS|WAITING_CUSTOMER|RESOLVED|CLOSED`), `subject`, `assigned_staff_user_id` (nullable), `resolved_at`.
- `support_ticket_messages`: `id`, `ticket_id` (FK -> `support_tickets.id`), `sender_user_id`, `sender_role` (`CUSTOMER|STAFF|SYSTEM`), `body`, `is_internal_note` (bool).

## 7. Engagement Analytics (`customer_engagement_daily`)
- `customer_engagement_daily`: `id`, `organization_id`, `restaurant_id`, `metric_date` (Date), `active_customers`, `new_customers`, `returning_customers`, `repeat_orders`, `reviews_submitted`, `avg_rating`, `points_earned`, `points_redeemed`, `promotions_redeemed`, `tickets_opened`, `tickets_resolved`, unique `(restaurant_id, metric_date)`.
