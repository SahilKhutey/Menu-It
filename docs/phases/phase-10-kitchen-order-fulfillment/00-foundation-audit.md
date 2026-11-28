# P10-00 Foundation Audit & Integration Design

**Audit Date:** 2026-11-28  
**Branch:** `develop` (`45c4708`)  
**Migration Head:** `0017_phase09_payments_billing`

---

## 1. Existing Component Reuse Matrix

| Existing Phase | Authoritative Component | Phase 10 Integration |
| --- | --- | --- |
| Phase 02 RBAC | `Permission`, `ORGANIZATION_ROLE_PERMISSIONS`, `BranchAssignment` | Extend `Permission` with `kitchen:*` permissions; validate active branch membership for staff assignments |
| Phase 03 Org & Branch | `Branch` (`uq_branch_org_restaurant_id`), `Restaurant` | 3-column composite tenant FKs & PostgreSQL `FORCE ROW LEVEL SECURITY` |
| Phase 05 Menu | `MenuProduct`, `MenuCategory` | Category/product station routing references `MenuCategory.id` / `MenuProduct.id`; ticket items snapshot names, variants, and modifiers |
| Phase 07 Dining | `DiningTable`, `DiningSession` | Dine-in handoff marks order `SERVED` without closing active `DiningSession` |
| Phase 08 Ordering | `Order` (`order_status == 'ACCEPTED'`), `OrderItem`, `OrderItemCustomization`, `OrderLifecycleService` | `order.accepted` creates 1 idempotent `KitchenTicket`; `KitchenFulfillmentService` delegates `PREPARING` / `READY` / `SERVED` / `DISPATCHED` / `COMPLETED` back to `OrderLifecycleService` |
| Phase 09 Payments | `Order.payment_status` | Kitchen preparation never mutates payment state |
| FCD-10 Events | `EventOutboxModel` | Publishes `kitchen.ticket.*`, `kitchen.item.*`, `kitchen.fulfillment.completed`; SSE `/kitchen/branches/{branch_id}/events` streams live dashboard snapshots |

---

## 2. Resolution of Section 2.2 Critical Questions
1. Phase 08 `OrderStatus` already defines `ACCEPTED`, `PREPARING`, `READY`, `SERVED`, `DISPATCHED`, `COMPLETED`.
2. `OrderStatusHistory` + `OrderLifecycleService.transition_order()` already exist.
3. `OrderItem` and `OrderItemCustomization` are immutable snapshots.
4. `OrderModification` records post-submission changes without overwriting original snapshots.
5. `OrderItem.quantity` is stored per line; Phase 10 adds `completed_quantity` on `kitchen_ticket_items`.
6. No `preparation_seconds` or `station_id` exists on `MenuProduct` yet; Phase 10 stores prep estimates in `kitchen_station_categories` & `kitchen_ticket_items`.
7. Zero existing `KitchenTicket` / `KitchenStation` tables exist (`0018_phase10_kitchen_fulfillment` is clean greenfield).
