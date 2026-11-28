# Phase 07 Completion Report — Table & Dining Operations

**Phase:** Phase 07 (`P07-00` – `P07-10`)  
**Branch:** `develop`  
**Date:** 2026-11-28

---

## Summary of Implemented Deliverables

### 1. Domain, Permissions & Database (`0015_phase07_table_operations`)
- **Permissions** (`apps/api/src/menu_it/authorization/permissions.py`, `policies.py`): added 19 fine-grained operational permissions (`floor:*`, `table:*`, `seating:manage`, `reservation:*`, `session:*`, `staff_assignment:manage`) mapped to `OrganizationRole` and `BranchRole`.
- **Domain Rules** (`apps/api/src/menu_it/domain/table_operations/rules.py`): `TableOperationalStatus`, `ReservationStatus`, `DiningSessionStatus`, `StaffAssignmentRole`, state transition validators, single/combined table capacity checks, buffered reservation interval overlap detection, and opaque public table token generation.
- **ORM Models & Migration**: `apps/api/src/menu_it/database/models/table_operations.py` and `apps/api/alembic/versions/0015_phase07_table_operations.py` implementing 11 tenant-isolated tables with 3-column composite FKs to `branches`, partial unique indexes (`uq_session_tables_active_table`, `uq_active_qr_per_table`, `uq_active_table_per_qr`), and PostgreSQL `FORCE ROW LEVEL SECURITY`.

### 2. Modular Services, SSE Stream & API Endpoints
- **Services** (`apps/api/src/menu_it/services/table_operations.py`): `FloorService`, `TableService`, `TableStatusService`, `TableQRAssignmentService`, `ReservationService`, `DiningSessionService`, `TransferService`, `StaffAssignmentService`, and `LiveOperationsService` emitting post-commit `EventOutboxModel` operational events.
- **API Router** (`apps/api/src/menu_it/api/v1/endpoints/table_operations.py`, registered in `api/v1/router.py` bringing total v1 routers to 22):
  - Floors, sections, tables, optimistic-locked status transitions, table QR assign/revoke, reservations lifecycle + conflict checks + seating, dining sessions (walk-in, complete, atomic transfer), staff assignments, live snapshot (`/branches/{branch_id}/live`), SSE stream (`/branches/{branch_id}/events`), and unauthenticated `/public/r/{slug}/t/{token}`.

### 3. Frontend Operations Workspace (`apps/web`)
- `apps/web/src/services/table-ops-api.ts`
- `apps/web/src/app/(dashboard)/operations/page.tsx` — Live Floor & Active Sessions
- `apps/web/src/app/(dashboard)/operations/floors/page.tsx` — Visual Floor & Table Editor (SVG canvas)
- `apps/web/src/app/(dashboard)/operations/reservations/page.tsx` — Reservations & Arrival Manager
- `apps/web/src/app/(public)/r/[slug]/t/[token]/page.tsx` — Opaque Table QR public menu entry
- `apps/web/src/config/navigation.config.ts` — Navigation links under `Operations`
