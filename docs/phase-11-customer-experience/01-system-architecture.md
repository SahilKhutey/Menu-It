# Phase 11 — System Architecture (`P11-01` – `P11-12`)

## 1. Domain Separation Principle
Phase 11 keeps customer identity, engagement, loyalty, promotions, reviews, notifications, support, and analytics as distinct, loosely coupled domain modules integrated with existing Menu-It services:

- **Customer Identity & Profile (`P11-01`, `P11-02`)**: Extends Phase 02 `User` and `UserProfile` with dining preferences, saved delivery addresses (`customer_addresses`), dietary tags, and marketing/privacy consents (`customer_consents`). Supports claiming prior guest orders (`Order.guest_session_hash` / tracking token) into a registered customer account.
- **Repeat Ordering & Favorites (`P11-03`, `P11-04`)**: Reads Phase 08 `Order` history and Phase 05 `Product` catalog to provide authenticated "Order Again" re-carting (via `CartService`) and saved favorites (`customer_favorites`) for restaurants and menu items.
- **Reviews & Moderation (`P11-05`)**: Stores customer ratings/reviews scoped to `(restaurant_id, product_id?, order_id?)` with verified-purchase checks against Phase 08 completed orders, staff replies, moderation status (`PENDING`, `PUBLISHED`, `HIDDEN`, `FLAGGED`), and materialized `rating_aggregates`.
- **Loyalty & Rewards Ledger (`P11-06`)**: Per-restaurant `loyalty_programs` rules, per-customer `loyalty_accounts` balance & tier, and an **append-only** `loyalty_transactions` ledger (`EARN`, `REDEEM`, `EXPIRE`, `ADJUST`, `CLAWBACK`) with idempotency keys.
- **Promotions & Coupons (`P11-07`)**: Configurable `promotions` (`PERCENTAGE`, `FIXED_AMOUNT`, `FREE_DELIVERY`, `BOGO`) with eligibility rules (date window, min order amount, max uses, per-customer limit, channel restriction) and `promotion_redemptions` reservation/consumption records.
- **Notifications & Preferences (`P11-08`)**: Reuses FCD-09 `NotificationModel` & `NotificationDeliveryModel`, gated by customer `notification_preferences` and `customer_consents`.
- **Customer Support (`P11-09`)**: Order/dining issue resolution via `support_tickets` and threaded `support_ticket_messages` with SLA/priority and staff assignment.
- **Engagement Analytics (`P11-10`)**: Aggregates retention metrics (new vs returning customers, repeat order rate, average rating, loyalty earn/burn, coupon ROI, support volume) into `customer_engagement_daily` and live query endpoints.

## 2. Event-Driven Integration (FCD-10 Outbox)
Phase 11 emits domain events via `EventOutboxModel`:
- `customer.profile.updated`
- `customer.guest_orders.claimed`
- `customer.review.submitted` / `customer.review.moderated`
- `customer.loyalty.points_earned` / `customer.loyalty.points_redeemed`
- `customer.promotion.redeemed`
- `customer.support_ticket.created` / `customer.support_ticket.updated` / `customer.support_ticket.resolved`
