"""Phase 10 Kitchen & Order Fulfillment modular services."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch
from menu_it.database.models.branch_assignment import BranchAssignment
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.kitchen import (
    KitchenEventInbox,
    KitchenFulfillmentRecord,
    KitchenStaffAssignment,
    KitchenStation,
    KitchenStationRoute,
    KitchenStatusHistory,
    KitchenTicket,
    KitchenTicketItem,
)
from menu_it.database.models.menu import MenuProduct
from menu_it.database.models.ordering import Order, OrderItem, OrderItemCustomization
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.kitchen.rules import (
    KitchenDomainError,
    KitchenItemStatus,
    KitchenPriority,
    KitchenTicketStatus,
    compute_queue_sort_key,
    estimate_parallel_prep_seconds,
    generate_ticket_number,
    is_ticket_ready,
    validate_kitchen_item_transition,
    validate_kitchen_ticket_transition,
)
from menu_it.domain.ordering.rules import OrderStatus
from menu_it.services.ordering import OrderLifecycleService


class _KitchenBase:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _require_branch(self, organization_id: UUID, branch_id: UUID) -> Branch:
        res = await self.session.execute(
            select(Branch).where(Branch.id == branch_id, Branch.organization_id == organization_id)
        )
        branch = res.scalar_one_or_none()
        if branch is None:
            raise EntityNotFoundError(f"Branch '{branch_id}' not found.")
        return branch

    async def _record_history(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        resource_type: str,
        resource_id: UUID,
        previous_status: str | None,
        new_status: str,
        actor_id: UUID | None,
        reason: str | None = None,
    ) -> None:
        self.session.add(
            KitchenStatusHistory(
                organization_id=organization_id,
                branch_id=branch_id,
                resource_type=resource_type,
                resource_id=resource_id,
                previous_status=previous_status,
                new_status=new_status,
                actor_user_id=actor_id,
                reason=reason,
            )
        )


class KitchenStationService(_KitchenBase):
    """P10-04 Station configuration and product/category routing."""

    async def list_stations(self, organization_id: UUID, branch_id: UUID) -> list[KitchenStation]:
        await self._require_branch(organization_id, branch_id)
        res = await self.session.execute(
            select(KitchenStation)
            .where(
                KitchenStation.organization_id == organization_id,
                KitchenStation.branch_id == branch_id,
                KitchenStation.is_active.is_(True),
            )
            .order_by(KitchenStation.display_order.asc(), KitchenStation.name.asc())
        )
        return list(res.scalars().all())

    async def create_station(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        name: str,
        code: str,
        station_type: str = "HOT_KITCHEN",
        description: str | None = None,
        is_default: bool = False,
    ) -> KitchenStation:
        branch = await self._require_branch(organization_id, branch_id)
        clean_code = code.strip().upper()
        dup_res = await self.session.execute(
            select(KitchenStation).where(
                KitchenStation.branch_id == branch_id,
                KitchenStation.code == clean_code,
            )
        )
        if dup_res.scalar_one_or_none() is not None:
            raise ConcurrencyConflictError(f"Station code '{clean_code}' already exists.")

        station = KitchenStation(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            name=name.strip(),
            code=clean_code,
            station_type=station_type,
            description=description,
            is_default=is_default,
        )
        self.session.add(station)
        await self.session.flush()
        return station

    async def add_route(
        self,
        *,
        organization_id: UUID,
        station_id: UUID,
        product_id: UUID | None = None,
        category_id: UUID | None = None,
        default_prep_seconds: int = 300,
    ) -> KitchenStationRoute:
        station = await self.session.get(KitchenStation, station_id)
        if station is None or station.organization_id != organization_id:
            raise EntityNotFoundError("Kitchen station not found.")
        if product_id is None and category_id is None:
            raise BusinessRuleViolationError("Either product_id or category_id is required.")
        route = KitchenStationRoute(
            organization_id=organization_id,
            branch_id=station.branch_id,
            station_id=station.id,
            product_id=product_id,
            category_id=category_id,
            default_prep_seconds=max(30, default_prep_seconds),
        )
        self.session.add(route)
        await self.session.flush()
        return route

    async def update_station(
        self,
        *,
        organization_id: UUID,
        station_id: UUID,
        name: str | None = None,
        station_type: str | None = None,
        description: str | None = None,
        is_default: bool | None = None,
    ) -> KitchenStation:
        station = await self.session.get(KitchenStation, station_id)
        if station is None or station.organization_id != organization_id or not station.is_active:
            raise EntityNotFoundError("Kitchen station not found.")
        if name is not None and name.strip():
            station.name = name.strip()
        if station_type is not None and station_type.strip():
            station.station_type = station_type.strip()
        if description is not None:
            station.description = description
        if is_default is not None:
            station.is_default = is_default
        await self.session.flush()
        return station

    async def delete_station(self, *, organization_id: UUID, station_id: UUID) -> None:
        station = await self.session.get(KitchenStation, station_id)
        if station is None or station.organization_id != organization_id or not station.is_active:
            raise EntityNotFoundError("Kitchen station not found.")
        station.is_active = False
        station.is_default = False
        await self.session.flush()

    async def list_routes(
        self, *, organization_id: UUID, station_id: UUID
    ) -> list[KitchenStationRoute]:
        station = await self.session.get(KitchenStation, station_id)
        if station is None or station.organization_id != organization_id or not station.is_active:
            raise EntityNotFoundError("Kitchen station not found.")
        res = await self.session.execute(
            select(KitchenStationRoute)
            .where(
                KitchenStationRoute.organization_id == organization_id,
                KitchenStationRoute.station_id == station_id,
            )
            .order_by(KitchenStationRoute.created_at.asc())
        )
        return list(res.scalars().all())

    async def delete_route(
        self, *, organization_id: UUID, station_id: UUID, route_id: UUID
    ) -> None:
        route = await self.session.get(KitchenStationRoute, route_id)
        if (
            route is None
            or route.organization_id != organization_id
            or route.station_id != station_id
        ):
            raise EntityNotFoundError("Kitchen station route not found.")
        await self.session.delete(route)
        await self.session.flush()

    async def resolve_station_for_product(
        self, branch_id: UUID, product_id: UUID
    ) -> tuple[UUID | None, int]:
        prod_route_res = await self.session.execute(
            select(KitchenStationRoute).where(
                KitchenStationRoute.branch_id == branch_id,
                KitchenStationRoute.product_id == product_id,
            )
        )
        prod_route = prod_route_res.scalars().first()
        if prod_route is not None:
            return prod_route.station_id, prod_route.default_prep_seconds

        product = await self.session.get(MenuProduct, product_id)
        if product is not None:
            cat_route_res = await self.session.execute(
                select(KitchenStationRoute).where(
                    KitchenStationRoute.branch_id == branch_id,
                    KitchenStationRoute.category_id == product.category_id,
                )
            )
            cat_route = cat_route_res.scalars().first()
            if cat_route is not None:
                return cat_route.station_id, cat_route.default_prep_seconds

        def_res = await self.session.execute(
            select(KitchenStation).where(
                KitchenStation.branch_id == branch_id,
                KitchenStation.is_active.is_(True),
                KitchenStation.is_default.is_(True),
            )
        )
        default_station = def_res.scalars().first()
        if default_station is not None:
            return default_station.id, 300
        return None, 300


class KitchenQueueService(_KitchenBase):
    """P10-01, P10-02, P10-07 Idempotent ticket creation, priority queue & estimation."""

    async def ingest_accepted_order(
        self,
        *,
        organization_id: UUID,
        order_id: UUID,
        event_id: str | None = None,
    ) -> KitchenTicket:
        if event_id:
            inbox_res = await self.session.execute(
                select(KitchenEventInbox).where(
                    KitchenEventInbox.source == "ordering",
                    KitchenEventInbox.event_id == event_id,
                )
            )
            if inbox_res.scalar_one_or_none() is not None:
                existing_res = await self.session.execute(
                    select(KitchenTicket).where(KitchenTicket.order_id == order_id)
                )
                existing = existing_res.scalar_one_or_none()
                if existing is not None:
                    return existing

        order_res = await self.session.execute(
            select(Order).where(Order.id == order_id, Order.organization_id == organization_id)
        )
        order = order_res.scalar_one_or_none()
        if order is None:
            raise EntityNotFoundError("Order not found.")

        existing_ticket_res = await self.session.execute(
            select(KitchenTicket).where(KitchenTicket.order_id == order.id)
        )
        existing_ticket = existing_ticket_res.scalar_one_or_none()
        if existing_ticket is not None:
            return existing_ticket

        if order.order_status not in {OrderStatus.ACCEPTED.value, OrderStatus.PREPARING.value}:
            raise BusinessRuleViolationError(
                f"Order must be ACCEPTED before entering kitchen (current: '{order.order_status}')."
            )

        now = datetime.now(UTC)
        ticket = KitchenTicket(
            organization_id=order.organization_id,
            restaurant_id=order.restaurant_id,
            branch_id=order.branch_id,
            order_id=order.id,
            ticket_number=generate_ticket_number(),
            fulfillment_type=order.order_type,
            status=KitchenTicketStatus.QUEUED.value,
            priority=KitchenPriority.NORMAL.value,
            accepted_at=order.accepted_at or now,
            queued_at=now,
        )
        self.session.add(ticket)
        await self.session.flush()

        items_res = await self.session.execute(
            select(OrderItem).where(OrderItem.order_id == order.id)
        )
        station_svc = KitchenStationService(self.session)
        station_totals: dict[str, int] = {}

        for oi in items_res.scalars().all():
            cust_res = await self.session.execute(
                select(OrderItemCustomization).where(OrderItemCustomization.order_item_id == oi.id)
            )
            modifiers = [
                {
                    "type": c.customization_type,
                    "name": c.option_name,
                    "quantity": c.quantity,
                }
                for c in cust_res.scalars().all()
            ]
            station_id, prep_sec = await station_svc.resolve_station_for_product(
                order.branch_id, oi.source_product_id
            )
            st_key = str(station_id or "unassigned")
            station_totals[st_key] = station_totals.get(st_key, 0) + prep_sec

            self.session.add(
                KitchenTicketItem(
                    organization_id=order.organization_id,
                    ticket_id=ticket.id,
                    order_item_id=oi.id,
                    product_name_snapshot=oi.product_name,
                    modifiers_snapshot=modifiers,
                    special_instructions=oi.notes,
                    quantity=oi.quantity,
                    completed_quantity=0,
                    status=KitchenItemStatus.QUEUED.value,
                    station_id=station_id,
                    preparation_seconds=prep_sec,
                )
            )

        est_sec = estimate_parallel_prep_seconds(station_totals, assembly_buffer_seconds=120)
        ticket.estimated_ready_at = now + timedelta(seconds=est_sec)

        if event_id:
            self.session.add(
                KitchenEventInbox(
                    organization_id=order.organization_id,
                    source="ordering",
                    event_id=event_id,
                )
            )
        await self._record_history(
            organization_id=order.organization_id,
            branch_id=order.branch_id,
            resource_type="ticket",
            resource_id=ticket.id,
            previous_status=None,
            new_status=KitchenTicketStatus.QUEUED.value,
            actor_id=None,
            reason="Ingested accepted order",
        )
        self.session.add(
            EventOutboxModel(
                event_type="kitchen.ticket.created",
                aggregate_type="kitchen_ticket",
                aggregate_id=str(ticket.id),
                organization_id=order.organization_id,
                payload={"ticket_id": str(ticket.id), "order_id": str(order.id)},
            )
        )
        await self.session.flush()
        return ticket

    async def get_dashboard(
        self,
        organization_id: UUID,
        branch_id: UUID,
        *,
        status_filter: str | None = None,
        station_id: UUID | None = None,
    ) -> dict[str, Any]:
        await self._require_branch(organization_id, branch_id)
        stmt = select(KitchenTicket).where(
            KitchenTicket.organization_id == organization_id,
            KitchenTicket.branch_id == branch_id,
        )
        if status_filter:
            stmt = stmt.where(KitchenTicket.status == status_filter)
        res = await self.session.execute(stmt)
        tickets = list(res.scalars().all())
        tickets.sort(key=lambda t: compute_queue_sort_key(t.priority, t.queued_at))

        counts: dict[str, int] = {s.value: 0 for s in KitchenTicketStatus}
        ticket_views: list[dict[str, Any]] = []
        for t in tickets:
            counts[t.status] = counts.get(t.status, 0) + 1
            item_stmt = select(KitchenTicketItem).where(KitchenTicketItem.ticket_id == t.id)
            if station_id is not None:
                item_stmt = item_stmt.where(KitchenTicketItem.station_id == station_id)
            item_res = await self.session.execute(item_stmt)
            items = list(item_res.scalars().all())
            if station_id is not None and not items:
                continue
            ticket_views.append(
                {
                    "id": str(t.id),
                    "order_id": str(t.order_id),
                    "ticket_number": t.ticket_number,
                    "fulfillment_type": t.fulfillment_type,
                    "status": t.status,
                    "priority": t.priority,
                    "queued_at": t.queued_at.isoformat(),
                    "estimated_ready_at": t.estimated_ready_at.isoformat()
                    if t.estimated_ready_at
                    else None,
                    "version": t.version,
                    "items": [
                        {
                            "id": str(i.id),
                            "product_name": i.product_name_snapshot,
                            "modifiers": i.modifiers_snapshot,
                            "special_instructions": i.special_instructions,
                            "quantity": i.quantity,
                            "completed_quantity": i.completed_quantity,
                            "status": i.status,
                            "station_id": str(i.station_id) if i.station_id else None,
                            "version": i.version,
                        }
                        for i in items
                    ],
                }
            )

        return {
            "branch_id": str(branch_id),
            "counts": counts,
            "tickets": ticket_views,
        }


class KitchenLifecycleService(_KitchenBase):
    """P10-03, P10-05, P10-06 Ticket & item preparation lifecycle and priority overrides."""

    async def transition_ticket(
        self,
        *,
        organization_id: UUID,
        ticket_id: UUID,
        target_status: str,
        actor_id: UUID,
        expected_version: int | None = None,
        reason: str | None = None,
    ) -> KitchenTicket:
        res = await self.session.execute(
            select(KitchenTicket).where(
                KitchenTicket.id == ticket_id,
                KitchenTicket.organization_id == organization_id,
            )
        )
        ticket = res.scalar_one_or_none()
        if ticket is None:
            raise EntityNotFoundError("Kitchen ticket not found.")
        if expected_version is not None and ticket.version != expected_version:
            raise ConcurrencyConflictError("Stale kitchen ticket version.")

        if target_status in {
            KitchenTicketStatus.ON_HOLD.value,
            KitchenTicketStatus.BLOCKED.value,
            KitchenTicketStatus.CANCELLED.value,
        } and not (reason and reason.strip()):
            raise BusinessRuleViolationError(
                f"Reason is required when moving ticket to {target_status}."
            )

        try:
            prev_enum, next_enum = validate_kitchen_ticket_transition(ticket.status, target_status)
        except KitchenDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        now = datetime.now(UTC)
        ticket.status = next_enum.value
        ticket.version += 1
        if next_enum == KitchenTicketStatus.IN_PROGRESS and ticket.started_at is None:
            ticket.started_at = now
        elif next_enum == KitchenTicketStatus.READY:
            ticket.ready_at = now
        elif next_enum == KitchenTicketStatus.HANDED_OVER:
            ticket.completed_at = now

        await self._record_history(
            organization_id=ticket.organization_id,
            branch_id=ticket.branch_id,
            resource_type="ticket",
            resource_id=ticket.id,
            previous_status=prev_enum.value,
            new_status=next_enum.value,
            actor_id=actor_id,
            reason=reason,
        )

        order_svc = OrderLifecycleService(self.session)
        order = await self.session.get(Order, ticket.order_id)
        if order is not None:
            if (
                next_enum == KitchenTicketStatus.IN_PROGRESS
                and order.order_status == OrderStatus.ACCEPTED.value
            ):
                await order_svc.transition_order(
                    organization_id=organization_id,
                    order_id=order.id,
                    target_status=OrderStatus.PREPARING.value,
                    actor_id=actor_id,
                    actor_type="KITCHEN",
                    reason="Kitchen preparation started",
                )
            elif (
                next_enum == KitchenTicketStatus.READY
                and order.order_status == OrderStatus.PREPARING.value
            ):
                await order_svc.transition_order(
                    organization_id=organization_id,
                    order_id=order.id,
                    target_status=OrderStatus.READY.value,
                    actor_id=actor_id,
                    actor_type="KITCHEN",
                    reason="All kitchen items ready",
                )

        self.session.add(
            EventOutboxModel(
                event_type=f"kitchen.ticket.{next_enum.value}",
                aggregate_type="kitchen_ticket",
                aggregate_id=str(ticket.id),
                organization_id=ticket.organization_id,
                payload={"ticket_id": str(ticket.id), "status": next_enum.value},
            )
        )
        await self.session.flush()
        return ticket

    async def transition_item(
        self,
        *,
        organization_id: UUID,
        item_id: UUID,
        target_status: str,
        actor_id: UUID,
        expected_version: int | None = None,
        reason: str | None = None,
    ) -> KitchenTicketItem:
        res = await self.session.execute(
            select(KitchenTicketItem).where(
                KitchenTicketItem.id == item_id,
                KitchenTicketItem.organization_id == organization_id,
            )
        )
        item = res.scalar_one_or_none()
        if item is None:
            raise EntityNotFoundError("Kitchen ticket item not found.")
        if expected_version is not None and item.version != expected_version:
            raise ConcurrencyConflictError("Stale kitchen item version.")

        try:
            prev_enum, next_enum = validate_kitchen_item_transition(item.status, target_status)
        except KitchenDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        now = datetime.now(UTC)
        item.status = next_enum.value
        item.version += 1
        if next_enum == KitchenItemStatus.PREPARING and item.started_at is None:
            item.started_at = now
        elif next_enum == KitchenItemStatus.READY:
            item.completed_quantity = item.quantity
            item.ready_at = now

        ticket = await self.session.get(KitchenTicket, item.ticket_id)
        if ticket is not None:
            await self._record_history(
                organization_id=organization_id,
                branch_id=ticket.branch_id,
                resource_type="ticket_item",
                resource_id=item.id,
                previous_status=prev_enum.value,
                new_status=next_enum.value,
                actor_id=actor_id,
                reason=reason,
            )
            # Check if all sibling items are now ready
            if next_enum == KitchenItemStatus.READY:
                sib_res = await self.session.execute(
                    select(KitchenTicketItem).where(KitchenTicketItem.ticket_id == ticket.id)
                )
                sibs = list(sib_res.scalars().all())
                if is_ticket_ready([(s.status, s.quantity, s.completed_quantity) for s in sibs]):
                    if ticket.status == KitchenTicketStatus.ACKNOWLEDGED.value:
                        await self.transition_ticket(
                            organization_id=organization_id,
                            ticket_id=ticket.id,
                            target_status=KitchenTicketStatus.IN_PROGRESS.value,
                            actor_id=actor_id,
                        )
                    if ticket.status == KitchenTicketStatus.IN_PROGRESS.value:
                        await self.transition_ticket(
                            organization_id=organization_id,
                            ticket_id=ticket.id,
                            target_status=KitchenTicketStatus.READY.value,
                            actor_id=actor_id,
                        )
        await self.session.flush()
        return item

    async def set_priority(
        self,
        *,
        organization_id: UUID,
        ticket_id: UUID,
        priority: str,
        actor_id: UUID,
        reason: str | None = None,
    ) -> KitchenTicket:
        if priority not in {p.value for p in KitchenPriority}:
            raise BusinessRuleViolationError(f"Unsupported priority '{priority}'.")
        res = await self.session.execute(
            select(KitchenTicket).where(
                KitchenTicket.id == ticket_id,
                KitchenTicket.organization_id == organization_id,
            )
        )
        ticket = res.scalar_one_or_none()
        if ticket is None:
            raise EntityNotFoundError("Kitchen ticket not found.")
        ticket.priority = priority
        ticket.version += 1
        await self._record_history(
            organization_id=organization_id,
            branch_id=ticket.branch_id,
            resource_type="ticket_priority",
            resource_id=ticket.id,
            previous_status=None,
            new_status=priority,
            actor_id=actor_id,
            reason=reason,
        )
        await self.session.flush()
        return ticket


class KitchenStaffService(_KitchenBase):
    """P10-08 Kitchen staff assignment to stations & tickets."""

    async def assign_staff(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        staff_user_id: UUID,
        actor_id: UUID,
        station_id: UUID | None = None,
        ticket_id: UUID | None = None,
        assignment_type: str = "STATION",
    ) -> KitchenStaffAssignment:
        await self._require_branch(organization_id, branch_id)
        ba_res = await self.session.execute(
            select(BranchAssignment).where(
                BranchAssignment.organization_id == organization_id,
                BranchAssignment.branch_id == branch_id,
                BranchAssignment.user_id == staff_user_id,
                BranchAssignment.status == MembershipStatus.ACTIVE,
            )
        )
        if ba_res.scalar_one_or_none() is None:
            om_res = await self.session.execute(
                select(OrganizationMembership).where(
                    OrganizationMembership.organization_id == organization_id,
                    OrganizationMembership.user_id == staff_user_id,
                    OrganizationMembership.status == MembershipStatus.ACTIVE,
                )
            )
            if om_res.scalar_one_or_none() is None:
                raise BusinessRuleViolationError("Staff member does not belong to this branch.")

        row = KitchenStaffAssignment(
            organization_id=organization_id,
            branch_id=branch_id,
            staff_user_id=staff_user_id,
            station_id=station_id,
            ticket_id=ticket_id,
            assignment_type=assignment_type,
            assigned_by=actor_id,
        )
        self.session.add(row)
        await self.session.flush()
        return row


class KitchenFulfillmentService(_KitchenBase):
    """P10-10 Serve, Pickup & Dispatch handoff coordinated with Phase 08 OrderLifecycleService."""

    async def complete_handoff(
        self,
        *,
        organization_id: UUID,
        order_id: UUID,
        fulfillment_type: str,
        actor_id: UUID,
        handoff_reference: str | None = None,
        notes: str | None = None,
    ) -> KitchenFulfillmentRecord:
        t_res = await self.session.execute(
            select(KitchenTicket).where(
                KitchenTicket.order_id == order_id,
                KitchenTicket.organization_id == organization_id,
            )
        )
        ticket = t_res.scalar_one_or_none()
        if ticket is None:
            raise EntityNotFoundError("Kitchen ticket not found for order.")
        if ticket.status != KitchenTicketStatus.READY.value:
            raise BusinessRuleViolationError(
                f"Kitchen ticket must be READY before handoff (current: '{ticket.status}')."
            )

        dup_res = await self.session.execute(
            select(KitchenFulfillmentRecord).where(
                KitchenFulfillmentRecord.order_id == order_id,
                KitchenFulfillmentRecord.fulfillment_type == fulfillment_type,
            )
        )
        if dup_res.scalar_one_or_none() is not None:
            raise ConcurrencyConflictError("Order handoff has already been recorded.")

        record = KitchenFulfillmentRecord(
            organization_id=organization_id,
            branch_id=ticket.branch_id,
            order_id=order_id,
            fulfillment_type=fulfillment_type,
            status="COMPLETED",
            handed_over_by=actor_id,
            handoff_reference=handoff_reference,
            notes=notes,
        )
        self.session.add(record)

        await KitchenLifecycleService(self.session).transition_ticket(
            organization_id=organization_id,
            ticket_id=ticket.id,
            target_status=KitchenTicketStatus.HANDED_OVER.value,
            actor_id=actor_id,
            reason=f"Fulfillment handoff: {fulfillment_type}",
        )

        # Invoke Phase 08 OrderLifecycleService for canonical order state
        target_order_status = {
            "DINE_IN": OrderStatus.SERVED.value,
            "TAKEAWAY": OrderStatus.COMPLETED.value,
            "DELIVERY": OrderStatus.DISPATCHED.value,
        }.get(fulfillment_type, OrderStatus.COMPLETED.value)

        await OrderLifecycleService(self.session).transition_order(
            organization_id=organization_id,
            order_id=order_id,
            target_status=target_order_status,
            actor_id=actor_id,
            actor_type="KITCHEN",
            reason=f"Kitchen {fulfillment_type} handoff completed",
        )
        self.session.add(
            EventOutboxModel(
                event_type="kitchen.fulfillment.completed",
                aggregate_type="kitchen_fulfillment",
                aggregate_id=str(order_id),
                organization_id=organization_id,
                payload={"order_id": str(order_id), "fulfillment_type": fulfillment_type},
            )
        )
        await self.session.flush()
        return record
