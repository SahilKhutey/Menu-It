# Phase 07 API Specification & Permissions

**Prefix:** `/api/v1/table-operations` (plus public `/api/v1/public/r/{slug}/t/{token}`)

## Permission Mapping (Extending `Permission`)
- `floor:read`, `floor:manage`
- `table:read`, `table:create`, `table:update`, `table:deactivate`, `table:status_manage`, `table:qr_manage`
- `seating:manage`
- `reservation:read`, `reservation:create`, `reservation:update`, `reservation:cancel`, `reservation:assign_table`
- `session:read`, `session:open`, `session:complete`, `session:transfer`
- `staff_assignment:manage`

Organization Owners/Admins receive all operational permissions; `BranchRole.BRANCH_MANAGER` receives branch-scoped operational management; `BranchRole.BRANCH_STAFF` receives read + seating/status/session operations.

## Endpoints
- `GET /table-operations/branches/{branch_id}/floors` | `POST` | `PATCH /floors/{floor_id}` | `DELETE /floors/{floor_id}`
- `POST /table-operations/floors/{floor_id}/sections` | `PATCH /sections/{section_id}`
- `GET /table-operations/branches/{branch_id}/tables` | `POST` | `PATCH /tables/{table_id}` | `POST /tables/{table_id}/status`
- `POST /table-operations/tables/{table_id}/qr` | `DELETE /table-operations/tables/{table_id}/qr`
- `GET /table-operations/branches/{branch_id}/reservations` | `POST` | `POST /reservations/{id}/confirm` | `POST /reservations/{id}/check-in` | `POST /reservations/{id}/assign-tables` | `POST /reservations/{id}/seat` | `POST /reservations/{id}/cancel` | `POST /reservations/{id}/no-show`
- `GET /table-operations/branches/{branch_id}/sessions` | `POST` (walk-in) | `POST /sessions/{id}/start` | `POST /sessions/{id}/billing` | `POST /sessions/{id}/complete` | `POST /sessions/{id}/transfer`
- `POST /table-operations/tables/{table_id}/staff-assignments` | `DELETE /table-operations/tables/{table_id}/staff-assignments/{assignment_id}`
- `GET /table-operations/branches/{branch_id}/live` (snapshot) & `GET /table-operations/branches/{branch_id}/events` (SSE stream)
- `GET /public/r/{slug}/t/{token}` (unauthenticated table QR resolution)
