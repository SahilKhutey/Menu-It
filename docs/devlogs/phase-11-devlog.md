# Phase 11 Devlog — Customer Experience & Engagement

Implemented the customer engagement ecosystem on top of existing Phase 02 Identity (`User`/`UserProfile`), Phase 08 Ordering (`Order`, `CartService`), FCD-09 Notifications, and FCD-10 `EventOutboxModel`.

Key architectural invariants:
- `CustomerProfile`, `CustomerAddress`, and `CustomerConsent` extend Phase 02 `User` without creating a second auth store.
- Guest orders are claimed securely via SHA-256 `tracking_token_hash` matching, and "Order Again" seeds a Phase 08 `CustomerCart` via `CartService.create_cart` + `add_item`.
- Loyalty points use an append-only `loyalty_transactions` ledger with `idempotency_key` deduplication and automatic tier recalculation.
- Reviews verify completed Phase 08 orders for `is_verified_purchase` and maintain `rating_aggregates` on submit and moderation.
