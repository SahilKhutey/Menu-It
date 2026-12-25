# Phase 10 API Specification & Permissions

## Permissions (Extending `Permission`)
- `kitchen:dashboard_read`, `kitchen:ticket_read`, `kitchen:ticket_acknowledge`, `kitchen:ticket_prepare`, `kitchen:ticket_hold`, `kitchen:ticket_cancel`, `kitchen:priority_manage`, `kitchen:station_manage`, `kitchen:staff_assign`, `kitchen:fulfillment_serve`, `kitchen:fulfillment_dispatch`, `kitchen:history_read`

## Endpoints
- `GET /api/v1/kitchen/branches/{branch_id}/dashboard` & `GET /api/v1/kitchen/branches/{branch_id}/events` (SSE)
- `POST /api/v1/kitchen/orders/{order_id}/ingest` (idempotent ticket creation from accepted order)
- `GET /api/v1/kitchen/tickets` | `GET /api/v1/kitchen/tickets/{ticket_id}` | `GET /api/v1/kitchen/tickets/{ticket_id}/history`
- `POST /api/v1/kitchen/tickets/{ticket_id}/acknowledge` | `start` | `hold` | `resume` | `block` | `cancel` | `priority`
- `POST /api/v1/kitchen/items/{item_id}/start` | `hold` | `ready` | `block` | `cancel`
- `GET /api/v1/kitchen/stations` | `POST` | `PATCH /kitchen/stations/{station_id}` | `POST /kitchen/stations/{station_id}/routes`
- `POST /api/v1/kitchen/assignments` | `POST /kitchen/assignments/{assignment_id}/release`
- `POST /api/v1/kitchen/orders/{order_id}/serve` | `pickup` | `dispatch`
