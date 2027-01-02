"""Phase 07 Table & Dining Operations API endpoints (with SSE live stream & public table QR)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.branch_assignment import BranchAssignment, BranchRole
from menu_it.database.models.organization_membership import MembershipStatus
from menu_it.database.models.table_operations import (
    DiningSession,
    DiningTable,
    Reservation,
    RestaurantFloor,
    RestaurantSection,
)
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.table_operations.rules import DiningSessionStatus, ReservationStatus
from menu_it.platform.realtime.broker import branch_event_broker
from menu_it.services.table_operations import (
    DiningSessionService,
    FloorService,
    LiveOperationsService,
    ReservationService,
    StaffAssignmentService,
    TableQRAssignmentService,
    TableService,
    TableStatusService,
    TransferService,
)

router = APIRouter()


async def _require_branch_permission(
    session: AsyncSession,
    tenant: TenantContext,
    branch_id: UUID,
    permission: Permission,
) -> None:
    perms = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission in perms:
        return

    res = await session.execute(
        select(BranchAssignment).where(
            BranchAssignment.organization_id == tenant.organization_id,
            BranchAssignment.branch_id == branch_id,
            BranchAssignment.user_id == tenant.user_id,
            BranchAssignment.status == MembershipStatus.ACTIVE,
        )
    )
    assignment = res.scalar_one_or_none()
    if assignment is not None:
        if assignment.role == BranchRole.BRANCH_MANAGER:
            return
        if assignment.role == BranchRole.BRANCH_STAFF and permission in {
            Permission.FLOOR_READ,
            Permission.TABLE_READ,
            Permission.TABLE_STATUS_MANAGE,
            Permission.SEATING_MANAGE,
            Permission.RESERVATION_READ,
            Permission.RESERVATION_CREATE,
            Permission.RESERVATION_UPDATE,
            Permission.RESERVATION_ASSIGN_TABLE,
            Permission.SESSION_READ,
            Permission.SESSION_OPEN,
            Permission.SESSION_COMPLETE,
            Permission.SESSION_TRANSFER,
        }:
            return

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=f"Missing required permission '{permission.value}' for branch '{branch_id}'.",
    )


def _handle_error(exc: Exception) -> None:
    if isinstance(exc, EntityNotFoundError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, ConcurrencyConflictError):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, BusinessRuleViolationError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    raise exc


# ------------------------------------------------------------------
# Request Schemas
# ------------------------------------------------------------------


class FloorCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    floor_number: int = Field(default=1, ge=-10, le=200)
    description: str | None = None
    layout_width: float = Field(default=1000.0, gt=0, le=10000)
    layout_height: float = Field(default=700.0, gt=0, le=10000)


class FloorUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = None
    layout_width: float | None = Field(default=None, gt=0, le=10000)
    layout_height: float | None = Field(default=None, gt=0, le=10000)
    is_active: bool | None = None
    expected_version: int | None = None


class SectionCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    color: str | None = Field(default=None, max_length=20)
    sort_order: int = 0


class TableCreateRequest(BaseModel):
    floor_id: UUID
    section_id: UUID | None = None
    table_code: str = Field(..., min_length=1, max_length=40)
    display_name: str = Field(..., min_length=1, max_length=100)
    capacity_min: int = Field(default=1, ge=1)
    capacity_max: int = Field(default=4, ge=1)
    shape: str = "RECTANGLE"
    table_type: str = "STANDARD"
    position_x: float = 0.0
    position_y: float = 0.0
    width: float = Field(default=100.0, gt=0)
    height: float = Field(default=70.0, gt=0)
    rotation: float = 0.0


class TableUpdateRequest(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=100)
    section_id: UUID | None = None
    capacity_min: int | None = Field(default=None, ge=1)
    capacity_max: int | None = Field(default=None, ge=1)
    shape: str | None = None
    position_x: float | None = None
    position_y: float | None = None
    width: float | None = Field(default=None, gt=0)
    height: float | None = Field(default=None, gt=0)
    rotation: float | None = None
    is_active: bool | None = None
    expected_version: int | None = None


class TableStatusUpdateRequest(BaseModel):
    new_status: str
    reason: str | None = Field(default=None, max_length=255)
    expected_version: int | None = None
    held_minutes: int | None = Field(default=15, ge=1, le=240)


class ReservationCreateRequest(BaseModel):
    guest_name: str = Field(..., min_length=1, max_length=150)
    party_size: int = Field(..., ge=1, le=100)
    reservation_at: datetime
    estimated_duration_minutes: int = Field(default=90, ge=15, le=480)
    guest_phone: str | None = Field(default=None, max_length=30)
    guest_email: str | None = Field(default=None, max_length=255)
    guest_notes: str | None = None
    internal_notes: str | None = None
    source: str = "STAFF"


class AssignTablesRequest(BaseModel):
    table_ids: list[UUID] = Field(..., min_length=1)


class OpenSessionRequest(BaseModel):
    table_ids: list[UUID] = Field(..., min_length=1)
    party_size: int = Field(..., ge=1, le=100)
    guest_name: str | None = Field(default=None, max_length=150)
    notes: str | None = None


class TransferSessionRequest(BaseModel):
    destination_table_ids: list[UUID] = Field(..., min_length=1)
    reason: str | None = Field(default=None, max_length=255)


class StaffAssignmentRequest(BaseModel):
    staff_user_id: UUID
    assignment_role: str = "SERVER"
    session_id: UUID | None = None


def _ser_floor(f: RestaurantFloor) -> dict[str, Any]:
    return {
        "id": str(f.id),
        "branch_id": str(f.branch_id),
        "name": f.name,
        "description": f.description,
        "floor_number": f.floor_number,
        "layout_width": float(f.layout_width),
        "layout_height": float(f.layout_height),
        "is_active": f.is_active,
        "version": f.version,
    }


def _ser_section(s: RestaurantSection) -> dict[str, Any]:
    return {
        "id": str(s.id),
        "floor_id": str(s.floor_id),
        "name": s.name,
        "color": s.color,
        "sort_order": s.sort_order,
        "is_active": s.is_active,
    }


def _ser_table(t: DiningTable) -> dict[str, Any]:
    return {
        "id": str(t.id),
        "branch_id": str(t.branch_id),
        "floor_id": str(t.floor_id),
        "section_id": str(t.section_id) if t.section_id else None,
        "table_code": t.table_code,
        "display_name": t.display_name,
        "table_type": t.table_type,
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
    }


def _ser_reservation(r: Reservation) -> dict[str, Any]:
    return {
        "id": str(r.id),
        "branch_id": str(r.branch_id),
        "reservation_reference": r.reservation_reference,
        "guest_name": r.guest_name,
        "party_size": r.party_size,
        "reservation_at": r.reservation_at.isoformat(),
        "estimated_duration_minutes": r.estimated_duration_minutes,
        "status": r.status,
        "source": r.source,
        "guest_notes": r.guest_notes,
    }


def _ser_session(s: DiningSession) -> dict[str, Any]:
    return {
        "id": str(s.id),
        "branch_id": str(s.branch_id),
        "session_reference": s.session_reference,
        "reservation_id": str(s.reservation_id) if s.reservation_id else None,
        "party_size": s.party_size,
        "guest_name": s.guest_name,
        "session_status": s.session_status,
        "opened_at": s.opened_at.isoformat(),
        "completed_at": s.completed_at.isoformat() if s.completed_at else None,
        "version": s.version,
    }


# ------------------------------------------------------------------
# Floors & Sections (P07-02)
# ------------------------------------------------------------------


@router.get(
    "/table-operations/branches/{branch_id}/floors",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Table Operations — Floors"],
)
async def list_floors(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.FLOOR_READ)
    try:
        rows = await FloorService(session).list_floors(tenant.organization_id, branch_id)
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=[_ser_floor(r) for r in rows], request_id=get_request_id(request))


@router.post(
    "/table-operations/branches/{branch_id}/floors",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Floors"],
)
async def create_floor(
    branch_id: UUID,
    payload: FloorCreateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.FLOOR_MANAGE)
    try:
        floor = await FloorService(session).create_floor(
            organization_id=tenant.organization_id,
            branch_id=branch_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_floor(floor), request_id=get_request_id(request))


@router.patch(
    "/table-operations/floors/{floor_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Floors"],
)
async def update_floor(
    floor_id: UUID,
    payload: FloorUpdateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(RestaurantFloor, floor_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Floor not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.FLOOR_MANAGE
        )
        floor = await FloorService(session).update_floor(
            organization_id=tenant.organization_id,
            floor_id=floor_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_floor(floor), request_id=get_request_id(request))


@router.get(
    "/table-operations/floors/{floor_id}/sections",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Table Operations — Floors"],
)
async def list_sections(
    floor_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    floor = await session.get(RestaurantFloor, floor_id)
    if floor is None or floor.organization_id != tenant.organization_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Floor not found.")
    await _require_branch_permission(session, tenant, floor.branch_id, Permission.FLOOR_READ)
    rows = await FloorService(session).list_sections(tenant.organization_id, floor_id)
    return success_response(
        data=[_ser_section(r) for r in rows], request_id=get_request_id(request)
    )


@router.post(
    "/table-operations/floors/{floor_id}/sections",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Floors"],
)
async def create_section(
    floor_id: UUID,
    payload: SectionCreateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        floor = await session.get(RestaurantFloor, floor_id)
        if floor is None or floor.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Floor not found.")
        await _require_branch_permission(session, tenant, floor.branch_id, Permission.FLOOR_MANAGE)
        sec = await FloorService(session).create_section(
            organization_id=tenant.organization_id,
            floor_id=floor_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_section(sec), request_id=get_request_id(request))


# ------------------------------------------------------------------
# Tables, Status & QR Assignments (P07-01, P07-03, P07-04)
# ------------------------------------------------------------------


@router.get(
    "/table-operations/branches/{branch_id}/tables",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Table Operations — Tables"],
)
async def list_tables(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    floor_id: UUID | None = Query(default=None),
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.TABLE_READ)
    try:
        rows = await TableService(session).list_tables(
            tenant.organization_id, branch_id, floor_id=floor_id
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=[_ser_table(r) for r in rows], request_id=get_request_id(request))


@router.post(
    "/table-operations/branches/{branch_id}/tables",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Tables"],
)
async def create_table(
    branch_id: UUID,
    payload: TableCreateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.TABLE_CREATE)
    try:
        tbl = await TableService(session).create_table(
            organization_id=tenant.organization_id,
            branch_id=branch_id,
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_table(tbl), request_id=get_request_id(request))


@router.patch(
    "/table-operations/tables/{table_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Tables"],
)
async def update_table(
    table_id: UUID,
    payload: TableUpdateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(DiningTable, table_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Table not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.TABLE_UPDATE
        )
        tbl = await TableService(session).update_table(
            organization_id=tenant.organization_id,
            table_id=table_id,
            actor_id=tenant.user_id,
            **payload.model_dump(exclude_unset=True),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_table(tbl), request_id=get_request_id(request))


@router.post(
    "/table-operations/tables/{table_id}/status",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Tables"],
)
async def change_table_status(
    table_id: UUID,
    payload: TableStatusUpdateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(DiningTable, table_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Table not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.TABLE_STATUS_MANAGE
        )
        tbl = await TableStatusService(session).transition_status(
            organization_id=tenant.organization_id,
            table_id=table_id,
            new_status=payload.new_status,
            actor_id=tenant.user_id,
            reason=payload.reason,
            expected_version=payload.expected_version,
            held_minutes=payload.held_minutes,
        )
        await session.commit()
        await branch_event_broker.publish(
            "floor",
            tbl.branch_id,
            "table_updated",
            {"table_id": str(tbl.id), "status": tbl.operational_status},
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_table(tbl), request_id=get_request_id(request))


@router.post(
    "/table-operations/tables/{table_id}/qr",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — QR"],
)
async def assign_table_qr(
    table_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        tbl = await session.get(DiningTable, table_id)
        if tbl is None or tbl.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Dining table not found.")
        await _require_branch_permission(session, tenant, tbl.branch_id, Permission.TABLE_QR_MANAGE)
        data = await TableQRAssignmentService(session).assign_qr_to_table(
            organization_id=tenant.organization_id,
            table_id=table_id,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.delete(
    "/table-operations/tables/{table_id}/qr",
    response_model=APIResponse[dict[str, bool]],
    tags=["Table Operations — QR"],
)
async def revoke_table_qr(
    table_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        tbl = await session.get(DiningTable, table_id)
        if tbl is None or tbl.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Dining table not found.")
        await _require_branch_permission(session, tenant, tbl.branch_id, Permission.TABLE_QR_MANAGE)
        await TableQRAssignmentService(session).revoke_table_qr(
            organization_id=tenant.organization_id,
            table_id=table_id,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data={"revoked": True}, request_id=get_request_id(request))


# ------------------------------------------------------------------
# Reservations (P07-06)
# ------------------------------------------------------------------


@router.get(
    "/table-operations/branches/{branch_id}/reservations",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Table Operations — Reservations"],
)
async def list_reservations(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    status_filter: str | None = Query(default=None),
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.RESERVATION_READ)
    try:
        rows = await ReservationService(session).list_reservations(
            tenant.organization_id, branch_id, status_filter=status_filter
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data=[_ser_reservation(r) for r in rows], request_id=get_request_id(request)
    )


@router.post(
    "/table-operations/branches/{branch_id}/reservations",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Reservations"],
)
async def create_reservation(
    branch_id: UUID,
    payload: ReservationCreateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.RESERVATION_CREATE)
    try:
        res_row = await ReservationService(session).create_reservation(
            organization_id=tenant.organization_id,
            branch_id=branch_id,
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_reservation(res_row), request_id=get_request_id(request))


@router.post(
    "/table-operations/reservations/{reservation_id}/confirm",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Reservations"],
)
async def confirm_reservation(
    reservation_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(Reservation, reservation_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Reservation not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.RESERVATION_UPDATE
        )
        row = await ReservationService(session).transition_reservation(
            organization_id=tenant.organization_id,
            reservation_id=reservation_id,
            target_status=ReservationStatus.CONFIRMED.value,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_reservation(row), request_id=get_request_id(request))


@router.post(
    "/table-operations/reservations/{reservation_id}/check-in",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Reservations"],
)
async def check_in_reservation(
    reservation_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(Reservation, reservation_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Reservation not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.RESERVATION_UPDATE
        )
        row = await ReservationService(session).transition_reservation(
            organization_id=tenant.organization_id,
            reservation_id=reservation_id,
            target_status=ReservationStatus.CHECKED_IN.value,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_reservation(row), request_id=get_request_id(request))


@router.post(
    "/table-operations/reservations/{reservation_id}/cancel",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Reservations"],
)
async def cancel_reservation(
    reservation_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(Reservation, reservation_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Reservation not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.RESERVATION_CANCEL
        )
        row = await ReservationService(session).transition_reservation(
            organization_id=tenant.organization_id,
            reservation_id=reservation_id,
            target_status=ReservationStatus.CANCELLED.value,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_reservation(row), request_id=get_request_id(request))


@router.post(
    "/table-operations/reservations/{reservation_id}/no-show",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Reservations"],
)
async def mark_reservation_no_show(
    reservation_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(Reservation, reservation_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Reservation not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.RESERVATION_UPDATE
        )
        row = await ReservationService(session).transition_reservation(
            organization_id=tenant.organization_id,
            reservation_id=reservation_id,
            target_status=ReservationStatus.NO_SHOW.value,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_reservation(row), request_id=get_request_id(request))


@router.post(
    "/table-operations/reservations/{reservation_id}/assign-tables",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Reservations"],
)
async def assign_reservation_tables(
    reservation_id: UUID,
    payload: AssignTablesRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        res_row = await session.get(Reservation, reservation_id)
        if res_row is None or res_row.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Reservation not found.")
        await _require_branch_permission(
            session, tenant, res_row.branch_id, Permission.RESERVATION_ASSIGN_TABLE
        )
        assigned = await ReservationService(session).assign_tables(
            organization_id=tenant.organization_id,
            reservation_id=reservation_id,
            table_ids=payload.table_ids,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"assigned_count": len(assigned)}, request_id=get_request_id(request)
    )


@router.post(
    "/table-operations/reservations/{reservation_id}/seat",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Reservations"],
)
async def seat_reservation(
    reservation_id: UUID,
    payload: AssignTablesRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        res_row = await session.get(Reservation, reservation_id)
        if res_row is None or res_row.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Reservation not found.")
        await _require_branch_permission(
            session, tenant, res_row.branch_id, Permission.SEATING_MANAGE
        )
        sess = await DiningSessionService(session).open_session(
            organization_id=tenant.organization_id,
            branch_id=res_row.branch_id,
            table_ids=payload.table_ids,
            party_size=res_row.party_size,
            guest_name=res_row.guest_name,
            reservation_id=res_row.id,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_session(sess), request_id=get_request_id(request))


# ------------------------------------------------------------------
# Dining Sessions, Transfers & Staff Assignments (P07-05, P07-07, P07-08, P07-09)
# ------------------------------------------------------------------


@router.get(
    "/table-operations/branches/{branch_id}/sessions",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Table Operations — Sessions"],
)
async def list_sessions(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    active_only: bool = Query(default=True),
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.SESSION_READ)
    rows = await DiningSessionService(session).list_sessions(
        tenant.organization_id, branch_id, active_only=active_only
    )
    return success_response(
        data=[_ser_session(r) for r in rows], request_id=get_request_id(request)
    )


@router.post(
    "/table-operations/branches/{branch_id}/sessions",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Sessions"],
)
async def open_walk_in_session(
    branch_id: UUID,
    payload: OpenSessionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.SESSION_OPEN)
    try:
        sess = await DiningSessionService(session).open_session(
            organization_id=tenant.organization_id,
            branch_id=branch_id,
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_session(sess), request_id=get_request_id(request))


@router.post(
    "/table-operations/sessions/{session_id}/complete",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Sessions"],
)
async def complete_session(
    session_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        existing = await session.get(DiningSession, session_id)
        if existing is None or existing.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Dining session not found.")
        await _require_branch_permission(
            session, tenant, existing.branch_id, Permission.SESSION_COMPLETE
        )
        row = await DiningSessionService(session).transition_session(
            organization_id=tenant.organization_id,
            session_id=session_id,
            target_status=DiningSessionStatus.COMPLETED.value,
            actor_id=tenant.user_id,
        )
        await session.commit()
        await branch_event_broker.publish(
            "floor",
            row.branch_id,
            "session_updated",
            {"session_id": str(row.id), "status": row.session_status},
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_session(row), request_id=get_request_id(request))


@router.post(
    "/table-operations/sessions/{session_id}/transfer",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Transfers"],
)
async def transfer_session(
    session_id: UUID,
    payload: TransferSessionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        sess = await session.get(DiningSession, session_id)
        if sess is None or sess.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Dining session not found.")
        await _require_branch_permission(
            session, tenant, sess.branch_id, Permission.SESSION_TRANSFER
        )
        tr = await TransferService(session).transfer_session(
            organization_id=tenant.organization_id,
            session_id=session_id,
            destination_table_ids=payload.destination_table_ids,
            actor_id=tenant.user_id,
            reason=payload.reason,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "transfer_id": str(tr.id),
            "session_id": str(tr.session_id),
            "source_table_ids": tr.source_table_ids,
            "destination_table_ids": tr.destination_table_ids,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/table-operations/tables/{table_id}/staff-assignments",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Table Operations — Staff"],
)
async def assign_table_staff(
    table_id: UUID,
    payload: StaffAssignmentRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        tbl = await session.get(DiningTable, table_id)
        if tbl is None or tbl.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Dining table not found.")
        await _require_branch_permission(
            session, tenant, tbl.branch_id, Permission.STAFF_ASSIGNMENT_MANAGE
        )
        row = await StaffAssignmentService(session).assign_staff(
            organization_id=tenant.organization_id,
            table_id=table_id,
            staff_user_id=payload.staff_user_id,
            assignment_role=payload.assignment_role,
            session_id=payload.session_id,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "assignment_id": str(row.id),
            "table_id": str(row.table_id),
            "staff_user_id": str(row.staff_user_id),
            "assignment_role": row.assignment_role,
        },
        request_id=get_request_id(request),
    )


@router.delete(
    "/table-operations/tables/{table_id}/staff-assignments/{assignment_id}",
    response_model=APIResponse[dict[str, bool]],
    tags=["Table Operations — Staff"],
)
async def release_table_staff(
    table_id: UUID,
    assignment_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        tbl = await session.get(DiningTable, table_id)
        if tbl is None or tbl.organization_id != tenant.organization_id:
            raise EntityNotFoundError("Dining table not found.")
        await _require_branch_permission(
            session, tenant, tbl.branch_id, Permission.STAFF_ASSIGNMENT_MANAGE
        )
        await StaffAssignmentService(session).release_assignment(
            organization_id=tenant.organization_id, assignment_id=assignment_id
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data={"released": True}, request_id=get_request_id(request))


# ------------------------------------------------------------------
# Live Operations Snapshot, SSE Stream & Public Table QR (P07-04, P07-10)
# ------------------------------------------------------------------


@router.get(
    "/table-operations/branches/{branch_id}/live",
    response_model=APIResponse[dict[str, Any]],
    tags=["Table Operations — Live"],
)
async def get_live_operations_snapshot(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    await _require_branch_permission(session, tenant, branch_id, Permission.TABLE_READ)
    try:
        data = await LiveOperationsService(session).get_live_snapshot(
            tenant.organization_id, branch_id
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/table-operations/branches/{branch_id}/events",
    tags=["Table Operations — Live"],
)
async def stream_live_branch_events(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> StreamingResponse:
    """Authorized branch-scoped Server-Sent Events (SSE) snapshot/heartbeat stream."""
    await _require_branch_permission(session, tenant, branch_id, Permission.TABLE_READ)
    # Fetch initial snapshot and release DB connection immediately before opening long-lived SSE.
    snapshot = await LiveOperationsService(session).get_live_snapshot(
        tenant.organization_id, branch_id
    )
    await session.close()

    async def event_stream() -> AsyncGenerator[str, None]:
        yield f"event: snapshot\ndata: {json.dumps(snapshot)}\n\n"
        async with branch_event_broker.subscribe("floor", branch_id) as queue:
            while not await request.is_disconnected():
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=5.0)
                    yield f"event: {msg['event']}\ndata: {json.dumps(msg['data'])}\n\n"
                except TimeoutError:
                    yield f"event: heartbeat\ndata: {json.dumps({'branch_id': str(branch_id)})}\n\n"

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get(
    "/public/r/{slug}/t/{token}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Public Publishing"],
)
async def resolve_public_table_qr(
    slug: str,
    token: str,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        data = await TableQRAssignmentService(session).resolve_public_table_token(slug, token)
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))
