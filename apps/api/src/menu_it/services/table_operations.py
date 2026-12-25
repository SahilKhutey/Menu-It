"""Phase 07 Table & Dining Operations modular service layer."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.core.config import settings
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.branch_assignment import BranchAssignment
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.database.models.publishing import RestaurantQRCode
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.models.restaurant_configuration import RestaurantPublication
from menu_it.database.models.table_operations import (
    DiningSession,
    DiningSessionTable,
    DiningTable,
    Reservation,
    ReservationTableAssignment,
    RestaurantFloor,
    RestaurantSection,
    TableQRAssignment,
    TableStaffAssignment,
    TableStatusHistory,
    TableTransfer,
)
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.table_operations.rules import (
    DiningSessionStatus,
    ReservationStatus,
    StaffAssignmentRole,
    TableOperationalStatus,
    TableOperationsDomainError,
    TableTransitionError,
    generate_public_table_token,
    generate_reference_code,
    intervals_overlap,
    validate_party_capacity,
    validate_reservation_transition,
    validate_session_transition,
    validate_table_transition,
)
from menu_it.services.publishing import PublishingService


class _TableOpsBase:
    """Shared tenant/branch validation and outbox event emitter."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _require_branch(self, organization_id: UUID, branch_id: UUID) -> Branch:
        res = await self.session.execute(
            select(Branch).where(
                Branch.id == branch_id,
                Branch.organization_id == organization_id,
            )
        )
        branch = res.scalar_one_or_none()
        if branch is None:
            raise EntityNotFoundError(f"Branch '{branch_id}' not found.")
        return branch

    async def _emit_event(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        branch_id: UUID,
        event_type: str,
        aggregate_type: str,
        aggregate_id: UUID,
        actor_id: UUID | None,
        payload: dict[str, Any],
    ) -> None:
        self.session.add(
            EventOutboxModel(
                event_type=event_type,
                aggregate_type=aggregate_type,
                aggregate_id=str(aggregate_id),
                organization_id=organization_id,
                payload={
                    "event_id": str(uuid4()),
                    "event_type": event_type,
                    "schema_version": 1,
                    "organization_id": str(organization_id),
                    "restaurant_id": str(restaurant_id),
                    "branch_id": str(branch_id),
                    "aggregate_id": str(aggregate_id),
                    "occurred_at": datetime.now(UTC).isoformat(),
                    "actor_id": str(actor_id) if actor_id else None,
                    "payload": payload,
                },
            )
        )


class FloorService(_TableOpsBase):
    """P07-02 Floor and section management."""

    async def list_floors(self, organization_id: UUID, branch_id: UUID) -> list[RestaurantFloor]:
        await self._require_branch(organization_id, branch_id)
        res = await self.session.execute(
            select(RestaurantFloor)
            .where(
                RestaurantFloor.organization_id == organization_id,
                RestaurantFloor.branch_id == branch_id,
            )
            .order_by(RestaurantFloor.floor_number.asc())
        )
        return list(res.scalars().all())

    async def create_floor(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        name: str,
        floor_number: int = 1,
        description: str | None = None,
        layout_width: float = 1000.0,
        layout_height: float = 700.0,
    ) -> RestaurantFloor:
        branch = await self._require_branch(organization_id, branch_id)
        existing = await self.session.execute(
            select(RestaurantFloor).where(
                RestaurantFloor.branch_id == branch_id,
                RestaurantFloor.floor_number == floor_number,
            )
        )
        if existing.scalar_one_or_none() is not None:
            raise ConcurrencyConflictError(
                f"Floor number {floor_number} already exists in this branch."
            )
        floor = RestaurantFloor(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            name=name.strip(),
            description=description,
            floor_number=floor_number,
            layout_width=Decimal(str(layout_width)),
            layout_height=Decimal(str(layout_height)),
        )
        self.session.add(floor)
        await self.session.flush()
        return floor

    async def update_floor(
        self,
        *,
        organization_id: UUID,
        floor_id: UUID,
        name: str | None = None,
        description: str | None = None,
        layout_width: float | None = None,
        layout_height: float | None = None,
        is_active: bool | None = None,
        expected_version: int | None = None,
    ) -> RestaurantFloor:
        res = await self.session.execute(
            select(RestaurantFloor).where(
                RestaurantFloor.id == floor_id,
                RestaurantFloor.organization_id == organization_id,
            )
        )
        floor = res.scalar_one_or_none()
        if floor is None:
            raise EntityNotFoundError("Floor not found.")
        if expected_version is not None and floor.version != expected_version:
            raise ConcurrencyConflictError("Floor was modified concurrently.")
        if name is not None:
            floor.name = name.strip()
        if description is not None:
            floor.description = description
        if layout_width is not None:
            floor.layout_width = Decimal(str(layout_width))
        if layout_height is not None:
            floor.layout_height = Decimal(str(layout_height))
        if is_active is not None:
            floor.is_active = is_active
        floor.version += 1
        await self.session.flush()
        return floor

    async def list_sections(self, organization_id: UUID, floor_id: UUID) -> list[RestaurantSection]:
        res = await self.session.execute(
            select(RestaurantSection)
            .where(
                RestaurantSection.organization_id == organization_id,
                RestaurantSection.floor_id == floor_id,
            )
            .order_by(RestaurantSection.sort_order.asc(), RestaurantSection.name.asc())
        )
        return list(res.scalars().all())

    async def create_section(
        self,
        *,
        organization_id: UUID,
        floor_id: UUID,
        name: str,
        color: str | None = None,
        sort_order: int = 0,
    ) -> RestaurantSection:
        f_res = await self.session.execute(
            select(RestaurantFloor).where(
                RestaurantFloor.id == floor_id,
                RestaurantFloor.organization_id == organization_id,
            )
        )
        floor = f_res.scalar_one_or_none()
        if floor is None:
            raise EntityNotFoundError("Floor not found.")
        section = RestaurantSection(
            organization_id=organization_id,
            restaurant_id=floor.restaurant_id,
            branch_id=floor.branch_id,
            floor_id=floor.id,
            name=name.strip(),
            color=color,
            sort_order=sort_order,
        )
        self.session.add(section)
        await self.session.flush()
        return section


class TableStatusService(_TableOpsBase):
    """P07-03 Validated, optimistic-locked, auditable table status transitions."""

    async def transition_status(
        self,
        *,
        organization_id: UUID,
        table_id: UUID,
        new_status: str,
        actor_id: UUID | None,
        reason: str | None = None,
        expected_version: int | None = None,
        related_session_id: UUID | None = None,
        related_reservation_id: UUID | None = None,
        allow_occupied_release: bool = False,
        held_minutes: int | None = None,
    ) -> DiningTable:
        res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id == table_id,
                DiningTable.organization_id == organization_id,
            )
        )
        table = res.scalar_one_or_none()
        if table is None:
            raise EntityNotFoundError("Dining table not found.")
        if expected_version is not None and table.version != expected_version:
            raise ConcurrencyConflictError(
                f"Stale table version: expected {expected_version}, got {table.version}."
            )

        if (
            table.operational_status == TableOperationalStatus.OCCUPIED.value
            and new_status != TableOperationalStatus.OCCUPIED.value
            and not allow_occupied_release
        ):
            active_res = await self.session.execute(
                select(DiningSessionTable).where(
                    DiningSessionTable.table_id == table.id,
                    DiningSessionTable.released_at.is_(None),
                )
            )
            if active_res.scalar_one_or_none() is not None:
                raise BusinessRuleViolationError(
                    "Cannot change status of an occupied table with an active dining session."
                )

        try:
            prev_enum, next_enum = validate_table_transition(table.operational_status, new_status)
        except TableTransitionError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        table.operational_status = next_enum.value
        table.version += 1
        if next_enum == TableOperationalStatus.HELD:
            table.held_until = datetime.now(UTC) + timedelta(minutes=held_minutes or 15)
        else:
            table.held_until = None

        self.session.add(
            TableStatusHistory(
                organization_id=table.organization_id,
                restaurant_id=table.restaurant_id,
                branch_id=table.branch_id,
                table_id=table.id,
                previous_status=prev_enum.value,
                new_status=next_enum.value,
                reason=reason,
                related_session_id=related_session_id,
                related_reservation_id=related_reservation_id,
                changed_by=actor_id,
            )
        )
        await self._emit_event(
            organization_id=table.organization_id,
            restaurant_id=table.restaurant_id,
            branch_id=table.branch_id,
            event_type="table.status_changed",
            aggregate_type="dining_table",
            aggregate_id=table.id,
            actor_id=actor_id,
            payload={
                "table_id": str(table.id),
                "table_code": table.table_code,
                "previous_status": prev_enum.value,
                "new_status": next_enum.value,
                "table_version": table.version,
                "session_id": str(related_session_id) if related_session_id else None,
            },
        )
        await self.session.flush()
        return table


class TableService(_TableOpsBase):
    """P07-01 Table inventory and layout placement."""

    async def list_tables(
        self,
        organization_id: UUID,
        branch_id: UUID,
        *,
        floor_id: UUID | None = None,
    ) -> list[DiningTable]:
        await self._require_branch(organization_id, branch_id)
        stmt = select(DiningTable).where(
            DiningTable.organization_id == organization_id,
            DiningTable.branch_id == branch_id,
        )
        if floor_id is not None:
            stmt = stmt.where(DiningTable.floor_id == floor_id)
        stmt = stmt.order_by(DiningTable.table_code.asc())
        res = await self.session.execute(stmt)
        return list(res.scalars().all())

    async def create_table(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        floor_id: UUID,
        section_id: UUID | None,
        table_code: str,
        display_name: str,
        capacity_min: int = 1,
        capacity_max: int = 4,
        shape: str = "RECTANGLE",
        table_type: str = "STANDARD",
        position_x: float = 0.0,
        position_y: float = 0.0,
        width: float = 100.0,
        height: float = 70.0,
        rotation: float = 0.0,
        actor_id: UUID | None = None,
    ) -> DiningTable:
        branch = await self._require_branch(organization_id, branch_id)
        if capacity_min < 1 or capacity_max < capacity_min:
            raise BusinessRuleViolationError("capacity_max must be >= capacity_min >= 1.")
        if width <= 0 or height <= 0:
            raise BusinessRuleViolationError("Table width and height must be positive.")

        f_res = await self.session.execute(
            select(RestaurantFloor).where(
                RestaurantFloor.id == floor_id,
                RestaurantFloor.branch_id == branch_id,
                RestaurantFloor.organization_id == organization_id,
                RestaurantFloor.is_active.is_(True),
            )
        )
        floor = f_res.scalar_one_or_none()
        if floor is None:
            raise BusinessRuleViolationError("An active floor in this branch is required.")

        if section_id is not None:
            s_res = await self.session.execute(
                select(RestaurantSection).where(
                    RestaurantSection.id == section_id,
                    RestaurantSection.floor_id == floor.id,
                    RestaurantSection.branch_id == branch_id,
                )
            )
            if s_res.scalar_one_or_none() is None:
                raise BusinessRuleViolationError("Section does not belong to the selected floor.")

        clean_code = table_code.strip()
        dup_res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.branch_id == branch_id,
                DiningTable.table_code == clean_code,
            )
        )
        if dup_res.scalar_one_or_none() is not None:
            raise ConcurrencyConflictError(f"Table code '{clean_code}' already exists in branch.")

        table = DiningTable(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            floor_id=floor.id,
            section_id=section_id,
            table_code=clean_code,
            display_name=display_name.strip(),
            table_type=table_type,
            capacity_min=capacity_min,
            capacity_max=capacity_max,
            shape=shape,
            position_x=Decimal(str(position_x)),
            position_y=Decimal(str(position_y)),
            width=Decimal(str(width)),
            height=Decimal(str(height)),
            rotation=Decimal(str(rotation)),
        )
        self.session.add(table)
        await self.session.flush()
        await self._emit_event(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            event_type="table.created",
            aggregate_type="dining_table",
            aggregate_id=table.id,
            actor_id=actor_id,
            payload={"table_id": str(table.id), "table_code": table.table_code},
        )
        await self.session.flush()
        return table

    async def update_table(
        self,
        *,
        organization_id: UUID,
        table_id: UUID,
        expected_version: int | None = None,
        actor_id: UUID | None = None,
        **updates: Any,
    ) -> DiningTable:
        res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id == table_id,
                DiningTable.organization_id == organization_id,
            )
        )
        table = res.scalar_one_or_none()
        if table is None:
            raise EntityNotFoundError("Dining table not found.")
        if expected_version is not None and table.version != expected_version:
            raise ConcurrencyConflictError("Stale table version.")

        if updates.get("is_active") is False:
            act_res = await self.session.execute(
                select(DiningSessionTable).where(
                    DiningSessionTable.table_id == table.id,
                    DiningSessionTable.released_at.is_(None),
                )
            )
            if act_res.scalar_one_or_none() is not None:
                raise BusinessRuleViolationError(
                    "Cannot deactivate a table with an active dining session."
                )

        for field in (
            "display_name",
            "section_id",
            "table_type",
            "capacity_min",
            "capacity_max",
            "shape",
            "is_active",
        ):
            if field in updates and updates[field] is not None:
                setattr(table, field, updates[field])

        for dec_field in ("position_x", "position_y", "width", "height", "rotation"):
            if dec_field in updates and updates[dec_field] is not None:
                setattr(table, dec_field, Decimal(str(updates[dec_field])))

        if table.capacity_min < 1 or table.capacity_max < table.capacity_min:
            raise BusinessRuleViolationError("capacity_max must be >= capacity_min >= 1.")
        table.version += 1
        await self._emit_event(
            organization_id=table.organization_id,
            restaurant_id=table.restaurant_id,
            branch_id=table.branch_id,
            event_type="table.updated",
            aggregate_type="dining_table",
            aggregate_id=table.id,
            actor_id=actor_id,
            payload={"table_id": str(table.id), "table_version": table.version},
        )
        await self.session.flush()
        return table


class TableQRAssignmentService(_TableOpsBase):
    """P07-04 Reuse Phase 06 QR service for opaque table routes."""

    async def assign_qr_to_table(
        self,
        *,
        organization_id: UUID,
        table_id: UUID,
        actor_id: UUID,
    ) -> dict[str, Any]:
        t_res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id == table_id,
                DiningTable.organization_id == organization_id,
                DiningTable.is_active.is_(True),
            )
        )
        table = t_res.scalar_one_or_none()
        if table is None:
            raise EntityNotFoundError("Active dining table not found.")

        # Revoke existing active assignment if present
        old_res = await self.session.execute(
            select(TableQRAssignment).where(
                TableQRAssignment.table_id == table.id,
                TableQRAssignment.revoked_at.is_(None),
            )
        )
        now = datetime.now(UTC)
        for old in old_res.scalars().all():
            old.revoked_at = now

        pub_svc = PublishingService(self.session)
        qr = await pub_svc.create_qr_code(
            organization_id=organization_id,
            restaurant_id=table.restaurant_id,
            actor_user_id=actor_id,
            label=f"Table {table.table_code}",
            target_type="table",
            branch_id=table.branch_id,
            table_number=table.table_code,
        )
        token = generate_public_table_token()
        assignment = TableQRAssignment(
            organization_id=organization_id,
            restaurant_id=table.restaurant_id,
            branch_id=table.branch_id,
            table_id=table.id,
            qr_code_id=qr.id,
            public_table_token=token,
            assigned_by=actor_id,
        )
        self.session.add(assignment)
        await self._emit_event(
            organization_id=organization_id,
            restaurant_id=table.restaurant_id,
            branch_id=table.branch_id,
            event_type="table.qr_assigned",
            aggregate_type="dining_table",
            aggregate_id=table.id,
            actor_id=actor_id,
            payload={"table_id": str(table.id), "qr_code_id": str(qr.id)},
        )
        await self.session.flush()
        slug = await pub_svc._get_effective_public_slug(organization_id, table.restaurant_id)
        base = settings.public_web_base_url.rstrip("/")
        return {
            "assignment_id": str(assignment.id),
            "table_id": str(table.id),
            "qr_code_id": str(qr.id),
            "public_table_token": token,
            "public_url": f"{base}/r/{slug}/t/{token}",
        }

    async def revoke_table_qr(
        self,
        *,
        organization_id: UUID,
        table_id: UUID,
        actor_id: UUID,
    ) -> None:
        res = await self.session.execute(
            select(TableQRAssignment).where(
                TableQRAssignment.table_id == table_id,
                TableQRAssignment.organization_id == organization_id,
                TableQRAssignment.revoked_at.is_(None),
            )
        )
        rows = list(res.scalars().all())
        if not rows:
            raise EntityNotFoundError("No active QR assignment found for this table.")
        now = datetime.now(UTC)
        for row in rows:
            row.revoked_at = now
        await self.session.flush()

    async def resolve_public_table_token(self, slug: str, token: str) -> dict[str, Any]:
        """Unauthenticated public resolution for /r/{slug}/t/{token}. Never opens a session."""
        res = await self.session.execute(
            select(TableQRAssignment).where(
                TableQRAssignment.public_table_token == token.strip(),
                TableQRAssignment.revoked_at.is_(None),
            )
        )
        assignment = res.scalar_one_or_none()
        if assignment is None:
            raise EntityNotFoundError("Table QR link is invalid or revoked.")

        # Verify slug matches this restaurant (prevents cross-tenant token probing)
        pub_res = await self.session.execute(
            select(RestaurantPublication).where(
                RestaurantPublication.restaurant_id == assignment.restaurant_id,
                RestaurantPublication.public_slug == slug.strip().lower(),
            )
        )
        pub = pub_res.scalar_one_or_none()
        if pub is None:
            rest_res = await self.session.execute(
                select(Restaurant).where(
                    Restaurant.id == assignment.restaurant_id,
                    Restaurant.slug == slug.strip().lower(),
                )
            )
            if rest_res.scalar_one_or_none() is None:
                raise EntityNotFoundError("Table QR does not belong to this restaurant.")

        table = await self.session.get(DiningTable, assignment.table_id)
        branch = await self.session.get(Branch, assignment.branch_id)
        if (
            table is None
            or not table.is_active
            or branch is None
            or branch.status != BranchStatus.ACTIVE
        ):
            raise EntityNotFoundError("Table or branch is unavailable.")

        qr = await self.session.get(RestaurantQRCode, assignment.qr_code_id)
        if qr is not None:
            qr.scan_count += 1
        session_res = await self.session.execute(
            select(DiningSession.id)
            .join(DiningSessionTable, DiningSessionTable.session_id == DiningSession.id)
            .where(
                DiningSessionTable.table_id == table.id,
                DiningSessionTable.released_at.is_(None),
                DiningSession.branch_id == branch.id,
                DiningSession.session_status.in_(
                    [
                        DiningSessionStatus.OPEN.value,
                        DiningSessionStatus.ACTIVE.value,
                        DiningSessionStatus.BILLING.value,
                    ]
                ),
            )
            .limit(1)
        )
        active_dining_session_id = session_res.scalar_one_or_none()
        await self.session.flush()
        return {
            "public_slug": slug.strip().lower(),
            "branch_slug": branch.slug,
            "table_id": str(table.id),
            "table_code": table.table_code,
            "display_name": table.display_name,
            "dining_session_id": str(active_dining_session_id)
            if active_dining_session_id
            else None,
        }


class ReservationService(_TableOpsBase):
    """P07-06 Reservation lifecycle, conflict detection, and table assignment."""

    async def list_reservations(
        self,
        organization_id: UUID,
        branch_id: UUID,
        *,
        status_filter: str | None = None,
    ) -> list[Reservation]:
        await self._require_branch(organization_id, branch_id)
        stmt = select(Reservation).where(
            Reservation.organization_id == organization_id,
            Reservation.branch_id == branch_id,
        )
        if status_filter:
            stmt = stmt.where(Reservation.status == status_filter)
        stmt = stmt.order_by(Reservation.reservation_at.asc())
        res = await self.session.execute(stmt)
        return list(res.scalars().all())

    async def create_reservation(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        guest_name: str,
        party_size: int,
        reservation_at: datetime,
        estimated_duration_minutes: int = 90,
        guest_phone: str | None = None,
        guest_email: str | None = None,
        guest_notes: str | None = None,
        internal_notes: str | None = None,
        source: str = "STAFF",
        actor_id: UUID | None = None,
    ) -> Reservation:
        branch = await self._require_branch(organization_id, branch_id)
        if party_size <= 0 or estimated_duration_minutes <= 0:
            raise BusinessRuleViolationError("Party size and duration must be positive.")
        if reservation_at.tzinfo is None:
            raise BusinessRuleViolationError("reservation_at must include timezone info.")

        reservation = Reservation(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            reservation_reference=generate_reference_code("RES"),
            guest_name=guest_name.strip(),
            guest_phone=guest_phone,
            guest_email=guest_email,
            party_size=party_size,
            reservation_at=reservation_at.astimezone(UTC),
            estimated_duration_minutes=estimated_duration_minutes,
            status=ReservationStatus.PENDING.value,
            guest_notes=guest_notes,
            internal_notes=internal_notes,
            source=source,
            created_by=actor_id,
        )
        self.session.add(reservation)
        await self.session.flush()
        await self._emit_event(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            event_type="reservation.created",
            aggregate_type="reservation",
            aggregate_id=reservation.id,
            actor_id=actor_id,
            payload={
                "reservation_id": str(reservation.id),
                "reference": reservation.reservation_reference,
                "party_size": reservation.party_size,
            },
        )
        await self.session.flush()
        return reservation

    async def transition_reservation(
        self,
        *,
        organization_id: UUID,
        reservation_id: UUID,
        target_status: str,
        actor_id: UUID | None = None,
    ) -> Reservation:
        res = await self.session.execute(
            select(Reservation).where(
                Reservation.id == reservation_id,
                Reservation.organization_id == organization_id,
            )
        )
        reservation = res.scalar_one_or_none()
        if reservation is None:
            raise EntityNotFoundError("Reservation not found.")
        try:
            _, next_enum = validate_reservation_transition(reservation.status, target_status)
        except TableTransitionError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        now = datetime.now(UTC)
        reservation.status = next_enum.value
        if next_enum == ReservationStatus.CHECKED_IN:
            reservation.checked_in_at = now
        elif next_enum == ReservationStatus.SEATED:
            reservation.seated_at = now
        elif next_enum == ReservationStatus.COMPLETED:
            reservation.completed_at = now

        if next_enum in {ReservationStatus.CANCELLED, ReservationStatus.NO_SHOW}:
            await self._release_reservation_tables(reservation, actor_id=actor_id)

        await self._emit_event(
            organization_id=reservation.organization_id,
            restaurant_id=reservation.restaurant_id,
            branch_id=reservation.branch_id,
            event_type=f"reservation.{next_enum.value.lower()}",
            aggregate_type="reservation",
            aggregate_id=reservation.id,
            actor_id=actor_id,
            payload={"reservation_id": str(reservation.id), "status": next_enum.value},
        )
        await self.session.flush()
        return reservation

    async def _release_reservation_tables(
        self, reservation: Reservation, *, actor_id: UUID | None
    ) -> None:
        assign_res = await self.session.execute(
            select(ReservationTableAssignment).where(
                ReservationTableAssignment.reservation_id == reservation.id,
                ReservationTableAssignment.assignment_status == "ACTIVE",
            )
        )
        now = datetime.now(UTC)
        status_svc = TableStatusService(self.session)
        for assign in assign_res.scalars().all():
            assign.assignment_status = "RELEASED"
            assign.released_at = now
            table = await self.session.get(DiningTable, assign.table_id)
            if table and table.operational_status == TableOperationalStatus.RESERVED.value:
                await status_svc.transition_status(
                    organization_id=reservation.organization_id,
                    table_id=table.id,
                    new_status=TableOperationalStatus.AVAILABLE.value,
                    actor_id=actor_id,
                    reason=f"Reservation {reservation.reservation_reference} released",
                    related_reservation_id=reservation.id,
                )

    async def assign_tables(
        self,
        *,
        organization_id: UUID,
        reservation_id: UUID,
        table_ids: list[UUID],
        actor_id: UUID | None = None,
    ) -> list[ReservationTableAssignment]:
        res = await self.session.execute(
            select(Reservation).where(
                Reservation.id == reservation_id,
                Reservation.organization_id == organization_id,
            )
        )
        reservation = res.scalar_one_or_none()
        if reservation is None:
            raise EntityNotFoundError("Reservation not found.")
        if reservation.status not in {
            ReservationStatus.PENDING.value,
            ReservationStatus.CONFIRMED.value,
            ReservationStatus.CHECKED_IN.value,
        }:
            raise BusinessRuleViolationError("Reservation state does not permit table assignment.")

        unique_ids = list(dict.fromkeys(table_ids))
        t_res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id.in_(unique_ids),
                DiningTable.organization_id == organization_id,
                DiningTable.branch_id == reservation.branch_id,
                DiningTable.is_active.is_(True),
            )
        )
        tables = list(t_res.scalars().all())
        if len(tables) != len(unique_ids):
            raise BusinessRuleViolationError("One or more selected tables are invalid.")

        try:
            validate_party_capacity(
                reservation.party_size, [(t.capacity_min, t.capacity_max) for t in tables]
            )
        except TableOperationsDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        # Conflict check against active assignments on the same tables
        conflict_res = await self.session.execute(
            select(ReservationTableAssignment, Reservation)
            .join(Reservation, Reservation.id == ReservationTableAssignment.reservation_id)
            .where(
                ReservationTableAssignment.table_id.in_(unique_ids),
                ReservationTableAssignment.assignment_status == "ACTIVE",
                Reservation.id != reservation.id,
                Reservation.status.in_(
                    [
                        ReservationStatus.PENDING.value,
                        ReservationStatus.CONFIRMED.value,
                        ReservationStatus.CHECKED_IN.value,
                        ReservationStatus.SEATED.value,
                    ]
                ),
            )
        )
        for _, other in conflict_res.all():
            if intervals_overlap(
                reservation.reservation_at,
                reservation.estimated_duration_minutes,
                other.reservation_at,
                other.estimated_duration_minutes,
            ):
                raise ConcurrencyConflictError(
                    f"Table conflict with reservation '{other.reservation_reference}'."
                )

        await self._release_reservation_tables(reservation, actor_id=actor_id)
        created: list[ReservationTableAssignment] = []
        status_svc = TableStatusService(self.session)
        for t in tables:
            assign = ReservationTableAssignment(
                organization_id=organization_id,
                restaurant_id=reservation.restaurant_id,
                branch_id=reservation.branch_id,
                reservation_id=reservation.id,
                table_id=t.id,
                assigned_by=actor_id,
                assignment_status="ACTIVE",
            )
            self.session.add(assign)
            created.append(assign)
            if t.operational_status == TableOperationalStatus.AVAILABLE.value:
                await status_svc.transition_status(
                    organization_id=organization_id,
                    table_id=t.id,
                    new_status=TableOperationalStatus.RESERVED.value,
                    actor_id=actor_id,
                    reason=f"Assigned to {reservation.reservation_reference}",
                    related_reservation_id=reservation.id,
                )
        await self.session.flush()
        return created


class DiningSessionService(_TableOpsBase):
    """P07-05 & P07-07 Seating and Dining Session lifecycle."""

    async def list_sessions(
        self,
        organization_id: UUID,
        branch_id: UUID,
        *,
        active_only: bool = True,
    ) -> list[DiningSession]:
        await self._require_branch(organization_id, branch_id)
        stmt = select(DiningSession).where(
            DiningSession.organization_id == organization_id,
            DiningSession.branch_id == branch_id,
        )
        if active_only:
            stmt = stmt.where(
                DiningSession.session_status.in_(
                    [
                        DiningSessionStatus.OPEN.value,
                        DiningSessionStatus.ACTIVE.value,
                        DiningSessionStatus.BILLING.value,
                    ]
                )
            )
        stmt = stmt.order_by(DiningSession.opened_at.desc())
        res = await self.session.execute(stmt)
        return list(res.scalars().all())

    async def open_session(
        self,
        *,
        organization_id: UUID,
        branch_id: UUID,
        table_ids: list[UUID],
        party_size: int,
        guest_name: str | None = None,
        reservation_id: UUID | None = None,
        notes: str | None = None,
        actor_id: UUID | None = None,
    ) -> DiningSession:
        branch = await self._require_branch(organization_id, branch_id)
        unique_ids = list(dict.fromkeys(table_ids))
        if not unique_ids:
            raise BusinessRuleViolationError("At least one table must be selected.")

        t_res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id.in_(unique_ids),
                DiningTable.organization_id == organization_id,
                DiningTable.branch_id == branch_id,
                DiningTable.is_active.is_(True),
            )
        )
        tables = list(t_res.scalars().all())
        if len(tables) != len(unique_ids):
            raise BusinessRuleViolationError("One or more selected tables are invalid.")

        try:
            validate_party_capacity(party_size, [(t.capacity_min, t.capacity_max) for t in tables])
        except TableOperationsDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        for t in tables:
            if t.operational_status not in {
                TableOperationalStatus.AVAILABLE.value,
                TableOperationalStatus.RESERVED.value,
                TableOperationalStatus.HELD.value,
            }:
                raise ConcurrencyConflictError(
                    f"Table '{t.table_code}' is currently '{t.operational_status}'."
                )
            active_link = await self.session.execute(
                select(DiningSessionTable).where(
                    DiningSessionTable.table_id == t.id,
                    DiningSessionTable.released_at.is_(None),
                )
            )
            if active_link.scalar_one_or_none() is not None:
                raise ConcurrencyConflictError(
                    f"Table '{t.table_code}' already has an active dining session."
                )

        now = datetime.now(UTC)
        session_row = DiningSession(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            session_reference=generate_reference_code("SES"),
            reservation_id=reservation_id,
            party_size=party_size,
            guest_name=guest_name,
            session_status=DiningSessionStatus.ACTIVE.value,
            opened_at=now,
            seated_at=now,
            opened_by=actor_id,
            notes=notes,
        )
        self.session.add(session_row)
        await self.session.flush()

        status_svc = TableStatusService(self.session)
        for idx, t in enumerate(tables):
            self.session.add(
                DiningSessionTable(
                    organization_id=organization_id,
                    restaurant_id=branch.restaurant_id,
                    branch_id=branch_id,
                    session_id=session_row.id,
                    table_id=t.id,
                    assignment_reason="Initial seating",
                    is_primary=(idx == 0),
                )
            )
            await status_svc.transition_status(
                organization_id=organization_id,
                table_id=t.id,
                new_status=TableOperationalStatus.OCCUPIED.value,
                actor_id=actor_id,
                reason=f"Seated session {session_row.session_reference}",
                related_session_id=session_row.id,
                related_reservation_id=reservation_id,
            )

        if reservation_id is not None:
            res_svc = ReservationService(self.session)
            await res_svc.transition_reservation(
                organization_id=organization_id,
                reservation_id=reservation_id,
                target_status=ReservationStatus.SEATED.value,
                actor_id=actor_id,
            )

        await self._emit_event(
            organization_id=organization_id,
            restaurant_id=branch.restaurant_id,
            branch_id=branch_id,
            event_type="dining_session.opened",
            aggregate_type="dining_session",
            aggregate_id=session_row.id,
            actor_id=actor_id,
            payload={
                "session_id": str(session_row.id),
                "session_reference": session_row.session_reference,
                "table_ids": [str(t.id) for t in tables],
            },
        )
        await self.session.flush()
        return session_row

    async def transition_session(
        self,
        *,
        organization_id: UUID,
        session_id: UUID,
        target_status: str,
        actor_id: UUID | None = None,
    ) -> DiningSession:
        res = await self.session.execute(
            select(DiningSession).where(
                DiningSession.id == session_id,
                DiningSession.organization_id == organization_id,
            )
        )
        row = res.scalar_one_or_none()
        if row is None:
            raise EntityNotFoundError("Dining session not found.")
        try:
            _, next_enum = validate_session_transition(row.session_status, target_status)
        except TableTransitionError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        now = datetime.now(UTC)
        row.session_status = next_enum.value
        row.version += 1
        if next_enum == DiningSessionStatus.BILLING:
            row.billing_started_at = now
        elif next_enum in {DiningSessionStatus.COMPLETED, DiningSessionStatus.CANCELLED}:
            row.completed_at = now
            row.closed_by = actor_id

            # Release all active tables -> CLEANING
            links_res = await self.session.execute(
                select(DiningSessionTable).where(
                    DiningSessionTable.session_id == row.id,
                    DiningSessionTable.released_at.is_(None),
                )
            )
            status_svc = TableStatusService(self.session)
            for link in links_res.scalars().all():
                link.released_at = now
                await status_svc.transition_status(
                    organization_id=organization_id,
                    table_id=link.table_id,
                    new_status=TableOperationalStatus.CLEANING.value,
                    actor_id=actor_id,
                    reason=f"Session {row.session_reference} {next_enum.value.lower()}",
                    related_session_id=row.id,
                    allow_occupied_release=True,
                )

            # Release active staff assignments linked to this session
            staff_res = await self.session.execute(
                select(TableStaffAssignment).where(
                    TableStaffAssignment.session_id == row.id,
                    TableStaffAssignment.released_at.is_(None),
                )
            )
            for sa_row in staff_res.scalars().all():
                sa_row.released_at = now

            if row.reservation_id and next_enum == DiningSessionStatus.COMPLETED:
                res_svc = ReservationService(self.session)
                await res_svc.transition_reservation(
                    organization_id=organization_id,
                    reservation_id=row.reservation_id,
                    target_status=ReservationStatus.COMPLETED.value,
                    actor_id=actor_id,
                )

            await self._emit_event(
                organization_id=row.organization_id,
                restaurant_id=row.restaurant_id,
                branch_id=row.branch_id,
                event_type="dining_session.completed",
                aggregate_type="dining_session",
                aggregate_id=row.id,
                actor_id=actor_id,
                payload={"session_id": str(row.id), "status": next_enum.value},
            )
        await self.session.flush()
        return row


class TransferService(_TableOpsBase):
    """P07-08 Atomic table transfers preserving dining session identity."""

    async def transfer_session(
        self,
        *,
        organization_id: UUID,
        session_id: UUID,
        destination_table_ids: list[UUID],
        actor_id: UUID,
        reason: str | None = None,
    ) -> TableTransfer:
        s_res = await self.session.execute(
            select(DiningSession).where(
                DiningSession.id == session_id,
                DiningSession.organization_id == organization_id,
            )
        )
        session_row = s_res.scalar_one_or_none()
        if session_row is None:
            raise EntityNotFoundError("Dining session not found.")
        if session_row.session_status not in {
            DiningSessionStatus.OPEN.value,
            DiningSessionStatus.ACTIVE.value,
            DiningSessionStatus.BILLING.value,
        }:
            raise BusinessRuleViolationError("Only active dining sessions can be transferred.")

        dest_ids = list(dict.fromkeys(destination_table_ids))
        t_res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id.in_(dest_ids),
                DiningTable.organization_id == organization_id,
                DiningTable.branch_id == session_row.branch_id,
                DiningTable.is_active.is_(True),
            )
        )
        dest_tables = list(t_res.scalars().all())
        if len(dest_tables) != len(dest_ids):
            raise BusinessRuleViolationError(
                "Destination tables must belong to the same active branch."
            )

        try:
            validate_party_capacity(
                session_row.party_size, [(t.capacity_min, t.capacity_max) for t in dest_tables]
            )
        except TableOperationsDomainError as exc:
            raise BusinessRuleViolationError(str(exc)) from exc

        for dt in dest_tables:
            if dt.operational_status != TableOperationalStatus.AVAILABLE.value:
                raise ConcurrencyConflictError(
                    f"Destination table '{dt.table_code}' is '{dt.operational_status}'."
                )

        now = datetime.now(UTC)
        cur_links_res = await self.session.execute(
            select(DiningSessionTable).where(
                DiningSessionTable.session_id == session_row.id,
                DiningSessionTable.released_at.is_(None),
            )
        )
        cur_links = list(cur_links_res.scalars().all())
        source_ids = [link.table_id for link in cur_links]

        status_svc = TableStatusService(self.session)
        for link in cur_links:
            link.released_at = now
            await status_svc.transition_status(
                organization_id=organization_id,
                table_id=link.table_id,
                new_status=TableOperationalStatus.CLEANING.value,
                actor_id=actor_id,
                reason=f"Transferred from session {session_row.session_reference}",
                related_session_id=session_row.id,
                allow_occupied_release=True,
            )

        for idx, dt in enumerate(dest_tables):
            self.session.add(
                DiningSessionTable(
                    organization_id=organization_id,
                    restaurant_id=session_row.restaurant_id,
                    branch_id=session_row.branch_id,
                    session_id=session_row.id,
                    table_id=dt.id,
                    assignment_reason="Table transfer",
                    is_primary=(idx == 0),
                )
            )
            await status_svc.transition_status(
                organization_id=organization_id,
                table_id=dt.id,
                new_status=TableOperationalStatus.OCCUPIED.value,
                actor_id=actor_id,
                reason=f"Transferred session {session_row.session_reference}",
                related_session_id=session_row.id,
            )

        transfer = TableTransfer(
            organization_id=organization_id,
            restaurant_id=session_row.restaurant_id,
            branch_id=session_row.branch_id,
            session_id=session_row.id,
            source_table_ids=[str(sid) for sid in source_ids],
            destination_table_ids=[str(did) for did in dest_ids],
            reason=reason,
            transferred_by=actor_id,
            transferred_at=now,
        )
        self.session.add(transfer)
        await self._emit_event(
            organization_id=organization_id,
            restaurant_id=session_row.restaurant_id,
            branch_id=session_row.branch_id,
            event_type="table.transferred",
            aggregate_type="dining_session",
            aggregate_id=session_row.id,
            actor_id=actor_id,
            payload={
                "session_id": str(session_row.id),
                "source_table_ids": [str(sid) for sid in source_ids],
                "destination_table_ids": [str(did) for did in dest_ids],
            },
        )
        await self.session.flush()
        return transfer


class StaffAssignmentService(_TableOpsBase):
    """P07-09 Branch-validated staff-to-table assignments."""

    async def assign_staff(
        self,
        *,
        organization_id: UUID,
        table_id: UUID,
        staff_user_id: UUID,
        assignment_role: str = StaffAssignmentRole.SERVER.value,
        session_id: UUID | None = None,
        actor_id: UUID | None = None,
    ) -> TableStaffAssignment:
        if assignment_role not in {r.value for r in StaffAssignmentRole}:
            raise BusinessRuleViolationError(f"Invalid assignment role '{assignment_role}'.")

        t_res = await self.session.execute(
            select(DiningTable).where(
                DiningTable.id == table_id,
                DiningTable.organization_id == organization_id,
            )
        )
        table = t_res.scalar_one_or_none()
        if table is None:
            raise EntityNotFoundError("Dining table not found.")

        # Validate active branch assignment or org membership
        ba_res = await self.session.execute(
            select(BranchAssignment).where(
                BranchAssignment.organization_id == organization_id,
                BranchAssignment.branch_id == table.branch_id,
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
                raise BusinessRuleViolationError(
                    "Staff user must have an active branch or organization membership."
                )

        if assignment_role == StaffAssignmentRole.SERVER.value:
            prev_res = await self.session.execute(
                select(TableStaffAssignment).where(
                    TableStaffAssignment.table_id == table.id,
                    TableStaffAssignment.assignment_role == StaffAssignmentRole.SERVER.value,
                    TableStaffAssignment.released_at.is_(None),
                )
            )
            now = datetime.now(UTC)
            for prev in prev_res.scalars().all():
                prev.released_at = now

        row = TableStaffAssignment(
            organization_id=organization_id,
            restaurant_id=table.restaurant_id,
            branch_id=table.branch_id,
            table_id=table.id,
            staff_user_id=staff_user_id,
            session_id=session_id,
            assignment_role=assignment_role,
            assigned_by=actor_id,
        )
        self.session.add(row)
        await self._emit_event(
            organization_id=organization_id,
            restaurant_id=table.restaurant_id,
            branch_id=table.branch_id,
            event_type="table.staff_assigned",
            aggregate_type="dining_table",
            aggregate_id=table.id,
            actor_id=actor_id,
            payload={
                "table_id": str(table.id),
                "staff_user_id": str(staff_user_id),
                "role": assignment_role,
            },
        )
        await self.session.flush()
        return row

    async def release_assignment(
        self,
        *,
        organization_id: UUID,
        assignment_id: UUID,
    ) -> None:
        res = await self.session.execute(
            select(TableStaffAssignment).where(
                TableStaffAssignment.id == assignment_id,
                TableStaffAssignment.organization_id == organization_id,
                TableStaffAssignment.released_at.is_(None),
            )
        )
        row = res.scalar_one_or_none()
        if row is None:
            raise EntityNotFoundError("Active staff assignment not found.")
        row.released_at = datetime.now(UTC)
        await self.session.flush()


class LiveOperationsService(_TableOpsBase):
    """P07-10 Live floor snapshot & recent outbox event feed."""

    async def get_live_snapshot(self, organization_id: UUID, branch_id: UUID) -> dict[str, Any]:
        await self._require_branch(organization_id, branch_id)
        floors = await FloorService(self.session).list_floors(organization_id, branch_id)
        tables = await TableService(self.session).list_tables(organization_id, branch_id)
        sessions = await DiningSessionService(self.session).list_sessions(
            organization_id, branch_id, active_only=True
        )
        reservations = await ReservationService(self.session).list_reservations(
            organization_id, branch_id
        )

        status_counts: dict[str, int] = {s.value: 0 for s in TableOperationalStatus}
        for t in tables:
            status_counts[t.operational_status] = status_counts.get(t.operational_status, 0) + 1

        qr_urls_by_table: dict[UUID, str] = {}
        if tables:
            qr_res = await self.session.execute(
                select(TableQRAssignment).where(
                    TableQRAssignment.organization_id == organization_id,
                    TableQRAssignment.branch_id == branch_id,
                    TableQRAssignment.revoked_at.is_(None),
                )
            )
            active_qrs = list(qr_res.scalars().all())
            if active_qrs:
                pub_svc = PublishingService(self.session)
                base = settings.public_web_base_url.rstrip("/")
                slug_cache: dict[UUID, str] = {}
                for assignment in active_qrs:
                    if assignment.restaurant_id not in slug_cache:
                        slug_cache[
                            assignment.restaurant_id
                        ] = await pub_svc._get_effective_public_slug(
                            organization_id, assignment.restaurant_id
                        )
                    slug = slug_cache[assignment.restaurant_id]
                    qr_urls_by_table[assignment.table_id] = (
                        f"{base}/r/{slug}/t/{assignment.public_table_token}"
                    )

        return {
            "branch_id": str(branch_id),
            "generated_at": datetime.now(UTC).isoformat(),
            "status_counts": status_counts,
            "floors": [
                {
                    "id": str(f.id),
                    "name": f.name,
                    "floor_number": f.floor_number,
                    "layout_width": float(f.layout_width),
                    "layout_height": float(f.layout_height),
                    "version": f.version,
                }
                for f in floors
            ],
            "tables": [
                {
                    "id": str(t.id),
                    "floor_id": str(t.floor_id),
                    "section_id": str(t.section_id) if t.section_id else None,
                    "table_code": t.table_code,
                    "display_name": t.display_name,
                    "capacity_min": t.capacity_min,
                    "capacity_max": t.capacity_max,
                    "shape": t.shape,
                    "position_x": float(t.position_x),
                    "position_y": float(t.position_y),
                    "width": float(t.width),
                    "height": float(t.height),
                    "rotation": float(t.rotation),
                    "operational_status": t.operational_status,
                    "is_active": t.is_active,
                    "version": t.version,
                    "qr_public_url": qr_urls_by_table.get(t.id),
                }
                for t in tables
            ],
            "active_sessions": [
                {
                    "id": str(s.id),
                    "session_reference": s.session_reference,
                    "party_size": s.party_size,
                    "guest_name": s.guest_name,
                    "session_status": s.session_status,
                    "opened_at": s.opened_at.isoformat(),
                }
                for s in sessions
            ],
            "upcoming_reservations_count": sum(
                1
                for r in reservations
                if r.status
                in {
                    ReservationStatus.PENDING.value,
                    ReservationStatus.CONFIRMED.value,
                    ReservationStatus.CHECKED_IN.value,
                }
            ),
        }
