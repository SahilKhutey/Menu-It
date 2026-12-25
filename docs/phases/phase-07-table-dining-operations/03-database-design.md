# Phase 07 Database Design (`0015_phase07_table_operations`)

## Approved Migration Plan
Down revision: `0014_phase06_publishing`  
Revision: `0015_phase07_table_operations`

### Tables
1. `restaurant_floors` — `(organization_id, restaurant_id, branch_id)` composite FK to `branches`; `UNIQUE(branch_id, floor_number)`.
2. `restaurant_sections` — FK to `restaurant_floors`; `UNIQUE(floor_id, name)`.
3. `dining_tables` — FK to `restaurant_floors` & `restaurant_sections`; `UNIQUE(branch_id, table_code)`; `version` for optimistic concurrency.
4. `table_status_history` — immutable audit trail of every status transition (`previous_status`, `new_status`, `reason`, `changed_by`, `changed_at`).
5. `reservations` — `UNIQUE(branch_id, reservation_reference)`.
6. `reservation_table_assignments` — links `reservations` and `dining_tables` with `assignment_status` (`ACTIVE`, `RELEASED`).
7. `dining_sessions` — `UNIQUE(branch_id, session_reference)`, optional `reservation_id`, `version`.
8. `dining_session_tables` — links `dining_sessions` and `dining_tables`; partial unique index on `table_id WHERE released_at IS NULL` prevents double-seating.
9. `table_transfers` — records atomic transfers (`source_table_ids`, `destination_table_ids`, `reason`, `transferred_by`).
10. `table_staff_assignments` — branch-validated staff assignments per table/session (`SERVER`, `ASSISTANT_SERVER`, `HOST`, `SUPERVISOR`, `MANAGER`).
11. `table_qr_assignments` — links `dining_tables.id` to Phase 06 `restaurant_qr_codes.id` with partial unique indexes on active assignments and unique `public_table_token`.

All 11 tables enable PostgreSQL `FORCE ROW LEVEL SECURITY` with `organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid`.
