# Phase 11 — API Contracts

All endpoints use standard `APIResponse[T]` envelopes and `/api/v1` prefix.

## 1. Customer Self-Service Endpoints (`/customer/*`)
- `GET /customer/profile` & `PUT /customer/profile`: Read/update `CustomerProfile` + Phase 02 `UserProfile` fields.
- `GET /customer/addresses`, `POST /customer/addresses`, `PATCH /customer/addresses/{id}`, `DELETE /customer/addresses/{id}`: Saved delivery addresses.
- `GET /customer/consents`, `PUT /customer/consents`: Manage privacy & marketing consents.
- `GET /customer/notification-preferences`, `PUT /customer/notification-preferences`: Manage notification channel preferences.
- `GET /customer/orders`, `POST /customer/orders/claim-guest`, `POST /customer/orders/{order_id}/reorder`: View customer order history, claim prior guest orders by tracking token, or re-create a Phase 08 `CustomerCart` from a past order.
- `GET /customer/favorites`, `POST /customer/favorites`, `DELETE /customer/favorites/{target_type}/{target_id}`: Manage favorite restaurants & menu items.
- `GET /customer/reviews`, `POST /customer/reviews`: List my reviews or submit a review (automatically marks `is_verified_purchase` if customer has a completed Phase 08 order).
- `GET /customer/loyalty`: View loyalty accounts, balances, tiers, and transaction history across restaurants.
- `POST /customer/promotions/validate`: Validate a promo code against a restaurant, order channel, and subtotal.
- `GET /customer/support/tickets`, `POST /customer/support/tickets`, `GET /customer/support/tickets/{ticket_id}`, `POST /customer/support/tickets/{ticket_id}/messages`: Create and converse on support tickets.

## 2. Public Engagement Endpoints (`/public/restaurants/{slug}/*`)
- `GET /public/restaurants/{slug}/reviews`: List published reviews and rating aggregate summary for a restaurant.
- `GET /public/restaurants/{slug}/promotions`: List active public promotions/coupons for a restaurant.

## 3. Merchant / Staff Engagement Endpoints (`/engagement/*`)
Scoped to `(organization_id, restaurant_id)` with RBAC permissions (`customers:read`, `reviews:moderate`, `loyalty:manage`, `promotions:manage`, `support:manage`, `analytics:read`):
- `GET /engagement/restaurants/{restaurant_id}/customers`: Customer directory derived from orders, loyalty, and reviews (order count, total spend, last order, loyalty points).
- `GET /engagement/restaurants/{restaurant_id}/reviews`, `PATCH /engagement/reviews/{review_id}/moderate`, `POST /engagement/reviews/{review_id}/reply`: Moderate reviews and post official staff replies.
- `GET /engagement/restaurants/{restaurant_id}/loyalty/program`, `PUT /engagement/restaurants/{restaurant_id}/loyalty/program`, `POST /engagement/restaurants/{restaurant_id}/loyalty/adjust`: Configure loyalty program and issue manual point adjustments.
- `GET /engagement/restaurants/{restaurant_id}/promotions`, `POST /engagement/restaurants/{restaurant_id}/promotions`, `PATCH /engagement/promotions/{promotion_id}`: Create, update, activate/deactivate promotions.
- `GET /engagement/restaurants/{restaurant_id}/support/tickets`, `PATCH /engagement/support/tickets/{ticket_id}`, `POST /engagement/support/tickets/{ticket_id}/messages`: Manage customer support queue, assign staff, update status/priority, and reply (or add internal notes).
- `GET /engagement/restaurants/{restaurant_id}/analytics`: Live retention, repeat ordering, rating breakdown, loyalty earn/burn, promotion usage, and support resolution metrics.
