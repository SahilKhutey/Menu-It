# P07-00 Foundation Audit & Phase Overview

**Audit Date:** 2026-11-28  
**Branch:** `develop` (`f0f4427`)

---

## 1. Existing Entity & Service Reuse Matrix (`P07-A01` – `P07-A10`)

| Audit ID | Area | Existing Authoritative Component | Phase 07 Reuse Strategy |
| --- | --- | --- | --- |
| `P07-A01` | Org / Restaurant / Branch | `Organization`, `Restaurant`, `Branch` (`uq_branch_org_restaurant_id`) | Every Phase 07 table carries `(organization_id, restaurant_id, branch_id)` with 3-column composite FK to `branches` |
| `P07-A02` | Staff & Permissions | `Permission` (`authorization/permissions.py`), `ORGANIZATION_ROLE_PERMISSIONS`, `BranchAssignment` (`BranchRole.BRANCH_MANAGER` / `BRANCH_STAFF`) | Extend `Permission` with table/floor/reservation/session/seating/staff-assignment permissions and enforce branch scope |
| `P07-A03` | Branch Configuration | `Branch.timezone`, `BranchWeeklyHour`, `BranchServiceConfiguration` (`dine_in`) | Read branch timezone & dine-in enablement from Phase 04 models; never duplicate |
| `P07-A04` | Phase 06 QR System | `RestaurantQRCode` (`restaurant_qr_codes`), `PublishingService.create_qr_code`, `generate_qr_svg`, `/r/[slug]` | Reuse `RestaurantQRCode` via `table_qr_assignments.qr_code_id` + opaque table token route `/r/{slug}/t/{token}` |
| `P07-A05` | FCD-09 Shared Services | `Settings`, `success_response`, `APIResponse`, structured logging | Use existing FastAPI router, `get_db_session`, `get_tenant_context_from_request`, and `get_request_id` |
| `P07-A06` | FCD-10 Event Outbox | `EventOutboxModel`, `OutboxEventPublisher`, `OrganizationAuditEvent` | Emit post-commit operational events (`table.status_changed`, `dining_session.opened`, `table.transferred`, etc.) and stream via SSE |
| `P07-A07` | DB & Migrations | Head: `0014_phase06_publishing` (`FORCE ROW LEVEL SECURITY` on `organization_id`) | Next migration: `0015_phase07_table_operations` |
| `P07-A08` | Frontend Design System | `@menu-it/ui`, `PageContainer`, `navigation.config.ts`, `useAuth`, `useActiveOrganization` | Add Dining Operations workspace (`/operations`, `/operations/floors`, `/operations/reservations`) |
| `P07-A09` | Test Infrastructure | `pytest` (`apps/api/tests/unit/`) + `vitest` (`apps/web/tests/unit/`) | Unit & service tests in `test_phase07_table_operations.py` + Vitest UI tests |
| `P07-A10` | Existing Table/Booking Code | None found (`0` matches for `DiningTable`, `Reservation`, `DiningSession`, `WebSocket`, `EventSource`) | Clean greenfield implementation on top of Phases 02–06 |

---

## 2. Database Gap Analysis
All 12 Phase 07 tables are new and do not collide with any existing table in `0001`–`0014`:
`restaurant_floors`, `restaurant_sections`, `dining_tables`, `table_status_history`, `reservations`, `reservation_table_assignments`, `dining_sessions`, `dining_session_tables`, `table_transfers`, `table_staff_assignments`, `table_qr_assignments`, `dining_operation_events` (or reuse `EventOutboxModel` + branch-scoped live feed).

---

## 3. P07-01 Development Task List
1. Define Phase 07 pure domain enums, state transition guards, capacity & overlap policies in `apps/api/src/menu_it/domain/table_operations/rules.py`.
2. Implement ORM models in `apps/api/src/menu_it/database/models/table_operations.py` and register in `models/__init__.py`.
3. Create reviewed Alembic migration `0015_phase07_table_operations.py` with composite tenant FKs, partial unique indexes, and PostgreSQL `FORCE ROW LEVEL SECURITY`.
4. Implement modular application services (`FloorService`, `TableService`, `TableStatusService`, `ReservationService`, `SeatingService`, `DiningSessionService`, `TransferService`, `StaffAssignmentService`, `LiveOperationsService`).
5. Expose thin FastAPI endpoints under `/api/v1/table-operations/...` + SSE live stream + public `/r/{slug}/t/{token}` QR table resolver.
6. Build Dashboard Dining Operations UI (Live Floor, Visual Floor Editor, Reservations, Active Sessions).
