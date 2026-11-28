# Phase 07 Devlog — Table & Dining Operations

**Date:** 2026-11-28  
**Author:** Antigravity Engineering  
**Branch:** `develop`

## Key Engineering Decisions
1. **Strict Entity Separation**: Physical tables (`dining_tables`), planned bookings (`reservations`), active visits (`dining_sessions`), and QR entry points (`table_qr_assignments`) are modeled as independent entities with explicit join tables (`reservation_table_assignments`, `dining_session_tables`).
2. **3-Column Composite Tenant Foreign Keys**: All 11 Phase 07 tables enforce `(["organization_id", "restaurant_id", "branch_id"], ["branches.organization_id", "branches.restaurant_id", "branches.id"])` plus PostgreSQL `FORCE ROW LEVEL SECURITY`.
3. **Reuse of Phase 06 QR Infrastructure**: `TableQRAssignmentService` delegates QR creation to Phase 06 `PublishingService.create_qr_code` and maps an opaque `public_table_token` for `/r/{slug}/t/{token}`, which resolves read-only to the published menu without opening a dining session.
4. **Concurrency & Auditability**: Table status updates require `expected_version` checks (returning HTTP `409` on stale writes) and append immutable `TableStatusHistory` rows alongside transactional `EventOutboxModel` events.
