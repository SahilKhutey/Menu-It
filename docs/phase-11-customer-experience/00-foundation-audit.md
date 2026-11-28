# Phase 11 — Foundation Audit (`P11-00`)

**Status:** Completed (Audit & Integration Preparation)  
**Target Migration:** `0019_phase11_customer_experience` (follows `0018_phase10_kitchen_fulfillment`)

## 1. Purpose
Before writing migrations or implementing endpoints for Phase 11 (Customer Experience & Engagement), this audit verifies existing platform capabilities across Phases 02–10 and FCD-09/FCD-10 so Phase 11 reuses existing infrastructure cleanly without duplicating auth, orders, payments, notifications, or event pipelines.

## 2. Existing Module Inventory & Reuse Decisions

| Existing Module / File | Verified Capabilities | Phase 11 Reuse & Integration |
| :--- | :--- | :--- |
| **Phase 02 Identity (`database/models/user.py`, `user_profile.py`, `rbac.py`)** | `User` (`id`, `email`, `normalized_email`, `display_name`, `email_verified`, `status`), `UserProfile` (`first_name`, `last_name`, `phone_number`, `avatar_url`, `timezone`, `locale`), and `RoleScope.CUSTOMER` already exist. | Customer authentication, sessions, and security reuse Phase 02 `/v1/auth/*` and `User`. Phase 11 adds a 1:1 `customer_profiles` extension (dietary tags, default order channel, preferred branch, guest-claim metadata) rather than creating a parallel user table. |
| **Phase 03/04 Tenant & Config (`organization.py`, `restaurant.py`, `branch.py`, `restaurant_configuration.py`)** | Full multi-tenant hierarchy (`organization_id`, `restaurant_id`, `branch_id`) and branch service capabilities (`currency_code`, `timezone`, dine-in/takeaway/delivery toggles). | All merchant engagement features (loyalty programs, promotions, reviews, support tickets, engagement analytics) are strictly scoped to `(organization_id, restaurant_id)` with optional `branch_id`. |
| **Phase 05/06 Menu & Publishing (`menu.py`, `publishing.py`)** | Published storefront menus, products, categories, variants, and public slug routing (`/r/[slug]`). | Customer favorites (`customer_favorites`) and product reviews reference Phase 05 `products.id` / `restaurants.id` without duplicating catalog data. |
| **Phase 08 Ordering (`database/models/ordering.py`, `services/ordering.py`)** | `CustomerCart` & `Order` already carry `customer_id`, `guest_session_hash`, `tracking_token_hash`, `customer_name`, `customer_phone`, `customer_email`, `order_status`, `payment_status`, `discount_minor`, and `grand_total_minor`. | Verified-purchase reviews check `Order.order_status == "COMPLETED"` for `customer_id`; guest-order claiming updates `Order.customer_id` securely when `guest_session_hash` / `tracking_token_hash` matches; "Order Again" seeds a Phase 08 `CustomerCart` via `CartService`; checkout promotion validation plugs into Phase 08 discount calculation. |
| **Phase 09 Payments (`database/models/payments.py`)** | `PaymentTransaction`, `Refund`, `LedgerEntry` track authoritative paid amounts and refunds. | Loyalty earn/clawback and coupon redemption reversal listen to completed/refunded order & payment milestones without modifying payment records. |
| **Phase 10 Kitchen (`database/models/kitchen.py`)** | Kitchen queue and fulfillment readiness states (`READY`, `COMPLETED`). | Supports customer order-ready notifications and post-fulfillment review prompts. |
| **FCD-09 Notifications (`database/models/notification.py`, `api/v1/endpoints/notifications.py`)** | `NotificationModel` (`recipient_user_id`, `organization_id`, `type`, `title`, `body`, `payload`, `read_at`) and `NotificationDeliveryModel` (`channel`, `status`, `idempotency_key`) plus `GET /v1/notifications` and `PATCH /v1/notifications/{id}/read`. | Phase 11 reuses `NotificationModel` & `NotificationDeliveryModel` for customer in-app/email/push notifications, adding `notification_preferences` (opt-in/quiet hours per category & channel) on top of FCD-09. |
| **FCD-10 Event Outbox (`database/models/event_outbox.py`)** | `EventOutboxModel` (`event_id`, `event_type`, `organization_id`, `actor_user_id`, `correlation_id`, `payload`, `occurred_at`, `published_at`). | All Phase 11 domain milestones (review submitted/moderated, loyalty earned/redeemed, coupon redeemed, support ticket created/resolved) emit records to `event_outbox`. |
| **Frontend Shell (`apps/web/src/app/(dashboard)/customers/page.tsx`, `analytics/page.tsx`, `(public)/r/[slug]/page.tsx`)** | Placeholder `customers/page.tsx` and `analytics/page.tsx` exist in the dashboard; public storefront `/r/[slug]` and `/orders/[orderId]` are live. | Implement full Merchant CRM/Engagement workspace at `/customers` (tabs for Directory, Reviews, Loyalty, Promotions, Support, Analytics) and Customer Account / Orders / Favorites / Rewards / Support views in the public storefront experience (`/account`, `/account/orders`, `/account/rewards`, `/account/support`). |

## 3. Gap Analysis (New Domain Objects Needed in `0019_phase11_customer_experience`)
A search across `apps/api/src/menu_it` confirms **none** of the following domain models exist yet:
- `CustomerProfile`, `CustomerAddress`, `CustomerConsent` (`P11-01`, `P11-02`, `P11-12`)
- `CustomerFavorite` (`P11-04`)
- `Review`, `RatingAggregate` (`P11-05`)
- `LoyaltyProgram`, `LoyaltyAccount`, `LoyaltyTransaction` (`P11-06`)
- `Promotion`, `PromotionRedemption` (`P11-07`)
- `NotificationPreference` (`P11-08`)
- `SupportTicket`, `SupportTicketMessage` (`P11-09`)
- `CustomerEngagementDaily` (`P11-10`)

## 4. Security & Privacy Boundaries Verified
1. **Strict Tenant Isolation**: Restaurant staff can only access customer activity, reviews, loyalty balances, and support tickets scoped to their own `organization_id` / `restaurant_id`.
2. **RBAC Enforcement**: New fine-grained permissions (`customers:read`, `customers:manage`, `reviews:moderate`, `loyalty:manage`, `promotions:manage`, `support:manage`, `analytics:read`) will be registered in `authorization/permissions.py` and `authorization/policies.py`.
3. **Consent & Opt-In Gate**: Marketing communications require explicit `CustomerConsent` (`MARKETING_EMAIL`, `MARKETING_SMS`, `MARKETING_PUSH`) and `NotificationPreference` checks before dispatch.
4. **No Parallel Engines**: Loyalty points and promotion discounts remain separate ledgers/entities that inform Phase 08 checkout totals without duplicating orders or payments.
