# Phase 08 Devlog — Ordering & Cart Management

**Date:** 2026-11-28  
**Author:** Antigravity Engineering  
**Branch:** `develop`

## Key Engineering Decisions
1. **Zero Pricing/Catalog Duplication**: Reused Phase 05 `calculate_item_price_minor` and `validate_selection_count` directly inside `domain/ordering/rules.py` and `services/ordering.py` so cart previews and checkout submissions share the exact same integer minor-unit math.
2. **Cart vs. Order Boundary**: Carts store temporary customer intent and re-resolve live Phase 05 prices/availability at checkout; orders persist immutable snapshots (`order_items`, `order_item_customizations`, `order_delivery_addresses`, `order_price_breakdowns`).
3. **Transactional Idempotency**: `order_idempotency_records` scopes hashed `Idempotency-Key` values to `(branch_id, idempotency_key_hash)` and verifies `request_fingerprint` before returning cached responses or raising `409 Conflict` on payload mismatch.
4. **Separated Status Dimensions**: `orders` keeps `order_status`, `payment_status`, and `fulfillment_status` as distinct columns so payment workflows can integrate cleanly in subsequent phases.
