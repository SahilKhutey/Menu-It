"""Phase 10 Kitchen & Order Fulfillment API endpoints (KDS, Stations, Items, SSE & Handoff)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncGenerator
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
from menu_it.database.models.kitchen import KitchenStatusHistory, KitchenTicket
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.kitchen.rules import KitchenItemStatus, KitchenTicketStatus
from menu_it.platform.realtime.broker import branch_event_broker
from menu_it.services.kitchen import (
    KitchenFulfillmentService,
    KitchenLifecycleService,
    KitchenQueueService,
    KitchenStaffService,
    KitchenStationService,
)

router = APIRouter()


def _require_permission(tenant: TenantContext, permission: Permission) -> None:
    perms = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission not in perms:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Missing required permission '{permission.value}'.",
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


class TicketTransitionRequest(BaseModel):
    expected_version: int | None = None
    reason: str | None = Field(default=None, max_length=500)


class TicketPriorityRequest(BaseModel):
    priority: str
    reason: str | None = Field(default=None, max_length=500)


class StationCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    code: str = Field(..., min_length=1, max_length=40)
    station_type: str = "HOT_KITCHEN"
    description: str | None = None
    is_default: bool = False


class StationUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    station_type: str | None = None
    description: str | None = None
    is_default: bool | None = None


class StationRouteRequest(BaseModel):
    product_id: UUID | None = None
    category_id: UUID | None = None
    default_prep_seconds: int = Field(default=300, ge=30, le=7200)


class KitchenAssignmentRequest(BaseModel):
    branch_id: UUID
    staff_user_id: UUID
    station_id: UUID | None = None
    ticket_id: UUID | None = None
    assignment_type: str = "STATION"


class FulfillmentHandoffRequest(BaseModel):
    handoff_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=500)


# ------------------------------------------------------------------
# Dashboard, SSE & Ticket Ingestion (P10-01, P10-02)
# ------------------------------------------------------------------


@router.get(
    "/kitchen/branches/{branch_id}/dashboard",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Dashboard"],
)
async def get_kitchen_dashboard(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    status_filter: str | None = Query(default=None),
    station_id: UUID | None = Query(default=None),
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_DASHBOARD_READ)
    try:
        data = await KitchenQueueService(session).get_dashboard(
            tenant.organization_id,
            branch_id,
            status_filter=status_filter,
            station_id=station_id,
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/kitchen/branches/{branch_id}/events",
    tags=["Kitchen — Live"],
)
async def stream_kitchen_events(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> StreamingResponse:
    _require_permission(tenant, Permission.KITCHEN_DASHBOARD_READ)
    # Fetch initial snapshot and release DB connection immediately before opening long-lived SSE.
    snapshot = await KitchenQueueService(session).get_dashboard(tenant.organization_id, branch_id)
    await session.close()

    async def event_stream() -> AsyncGenerator[str, None]:
        yield f"event: snapshot\ndata: {json.dumps(snapshot)}\n\n"
        async with branch_event_broker.subscribe("kitchen", branch_id) as queue:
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


@router.post(
    "/kitchen/orders/{order_id}/ingest",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Kitchen — Queue"],
)
async def ingest_accepted_order(
    order_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_TICKET_ACKNOWLEDGE)
    try:
        ticket = await KitchenQueueService(session).ingest_accepted_order(
            organization_id=tenant.organization_id, order_id=order_id
        )
        await session.commit()
        await branch_event_broker.publish(
            "kitchen",
            ticket.branch_id,
            "ticket_ingested",
            {
                "ticket_id": str(ticket.id),
                "ticket_number": ticket.ticket_number,
                "status": ticket.status,
            },
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "ticket_id": str(ticket.id),
            "ticket_number": ticket.ticket_number,
            "status": ticket.status,
            "estimated_ready_at": ticket.estimated_ready_at.isoformat()
            if ticket.estimated_ready_at
            else None,
        },
        request_id=get_request_id(request),
    )


# ------------------------------------------------------------------
# Ticket Lifecycle & Priority (P10-03, P10-06)
# ------------------------------------------------------------------


async def _transition_ticket_endpoint(
    *,
    ticket_id: UUID,
    target_status: KitchenTicketStatus,
    perm: Permission,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: TenantContext,
    session: AsyncSession,
) -> dict[str, Any]:
    _require_permission(tenant, perm)
    try:
        ticket = await KitchenLifecycleService(session).transition_ticket(
            organization_id=tenant.organization_id,
            ticket_id=ticket_id,
            target_status=target_status.value,
            actor_id=tenant.user_id,
            expected_version=payload.expected_version,
            reason=payload.reason,
        )
        await session.commit()
        await branch_event_broker.publish(
            "kitchen",
            ticket.branch_id,
            "ticket_updated",
            {"ticket_id": str(ticket.id), "status": ticket.status, "version": ticket.version},
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(ticket.id), "status": ticket.status, "version": ticket.version},
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/acknowledge",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def acknowledge_ticket(
    ticket_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_ticket_endpoint(
        ticket_id=ticket_id,
        target_status=KitchenTicketStatus.ACKNOWLEDGED,
        perm=Permission.KITCHEN_TICKET_ACKNOWLEDGE,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/start",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def start_ticket(
    ticket_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_ticket_endpoint(
        ticket_id=ticket_id,
        target_status=KitchenTicketStatus.IN_PROGRESS,
        perm=Permission.KITCHEN_TICKET_PREPARE,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/hold",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def hold_ticket(
    ticket_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_ticket_endpoint(
        ticket_id=ticket_id,
        target_status=KitchenTicketStatus.ON_HOLD,
        perm=Permission.KITCHEN_TICKET_HOLD,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/resume",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def resume_ticket(
    ticket_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_ticket_endpoint(
        ticket_id=ticket_id,
        target_status=KitchenTicketStatus.IN_PROGRESS,
        perm=Permission.KITCHEN_TICKET_PREPARE,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/block",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def block_ticket(
    ticket_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_ticket_endpoint(
        ticket_id=ticket_id,
        target_status=KitchenTicketStatus.BLOCKED,
        perm=Permission.KITCHEN_TICKET_HOLD,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/cancel",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def cancel_ticket(
    ticket_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_ticket_endpoint(
        ticket_id=ticket_id,
        target_status=KitchenTicketStatus.CANCELLED,
        perm=Permission.KITCHEN_TICKET_CANCEL,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/tickets/{ticket_id}/priority",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Tickets"],
)
async def update_ticket_priority(
    ticket_id: UUID,
    payload: TicketPriorityRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_PRIORITY_MANAGE)
    try:
        ticket = await KitchenLifecycleService(session).set_priority(
            organization_id=tenant.organization_id,
            ticket_id=ticket_id,
            priority=payload.priority,
            actor_id=tenant.user_id,
            reason=payload.reason,
        )
        await session.commit()
        await branch_event_broker.publish(
            "kitchen",
            ticket.branch_id,
            "ticket_updated",
            {"ticket_id": str(ticket.id), "status": ticket.status, "version": ticket.version},
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(ticket.id), "priority": ticket.priority, "version": ticket.version},
        request_id=get_request_id(request),
    )


@router.get(
    "/kitchen/tickets/{ticket_id}/history",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Kitchen — Tickets"],
)
async def get_ticket_history(
    ticket_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_HISTORY_READ)
    res = await session.execute(
        select(KitchenStatusHistory)
        .where(
            KitchenStatusHistory.organization_id == tenant.organization_id,
            KitchenStatusHistory.resource_id == ticket_id,
        )
        .order_by(KitchenStatusHistory.occurred_at.asc())
    )
    return success_response(
        data=[
            {
                "previous_status": h.previous_status,
                "new_status": h.new_status,
                "reason": h.reason,
                "occurred_at": h.occurred_at.isoformat(),
            }
            for h in res.scalars().all()
        ],
        request_id=get_request_id(request),
    )


# ------------------------------------------------------------------
# Item-Level Preparation (P10-05)
# ------------------------------------------------------------------


async def _transition_item_endpoint(
    *,
    item_id: UUID,
    target_status: KitchenItemStatus,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: TenantContext,
    session: AsyncSession,
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_TICKET_PREPARE)
    try:
        item = await KitchenLifecycleService(session).transition_item(
            organization_id=tenant.organization_id,
            item_id=item_id,
            target_status=target_status.value,
            actor_id=tenant.user_id,
            expected_version=payload.expected_version,
            reason=payload.reason,
        )
        await session.commit()
        ticket = await session.get(KitchenTicket, item.ticket_id)
        if ticket is not None:
            await branch_event_broker.publish(
                "kitchen",
                ticket.branch_id,
                "item_updated",
                {"item_id": str(item.id), "status": item.status, "version": item.version},
            )
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "id": str(item.id),
            "status": item.status,
            "completed_quantity": item.completed_quantity,
            "version": item.version,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/items/{item_id}/start",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Items"],
)
async def start_item(
    item_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_item_endpoint(
        item_id=item_id,
        target_status=KitchenItemStatus.PREPARING,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/kitchen/items/{item_id}/ready",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Items"],
)
async def ready_item(
    item_id: UUID,
    payload: TicketTransitionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _transition_item_endpoint(
        item_id=item_id,
        target_status=KitchenItemStatus.READY,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


# ------------------------------------------------------------------
# Stations, Staff & Fulfillment Handoff (P10-04, P10-08, P10-10)
# ------------------------------------------------------------------


@router.get(
    "/kitchen/branches/{branch_id}/stations",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Kitchen — Stations"],
)
async def list_stations(
    branch_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_DASHBOARD_READ)
    rows = await KitchenStationService(session).list_stations(tenant.organization_id, branch_id)
    return success_response(
        data=[
            {
                "id": str(s.id),
                "name": s.name,
                "code": s.code,
                "station_type": s.station_type,
                "is_default": s.is_default,
            }
            for s in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/branches/{branch_id}/stations",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Kitchen — Stations"],
)
async def create_station(
    branch_id: UUID,
    payload: StationCreateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_STATION_MANAGE)
    try:
        st = await KitchenStationService(session).create_station(
            organization_id=tenant.organization_id,
            branch_id=branch_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(st.id), "name": st.name, "code": st.code, "station_type": st.station_type},
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/stations/{station_id}/routes",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Kitchen — Stations"],
)
async def add_station_route(
    station_id: UUID,
    payload: StationRouteRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_STATION_MANAGE)
    try:
        route = await KitchenStationService(session).add_route(
            organization_id=tenant.organization_id,
            station_id=station_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(route.id), "station_id": str(route.station_id)},
        request_id=get_request_id(request),
    )


@router.patch(
    "/kitchen/stations/{station_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Stations"],
)
async def update_station(
    station_id: UUID,
    payload: StationUpdateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_STATION_MANAGE)
    try:
        st = await KitchenStationService(session).update_station(
            organization_id=tenant.organization_id,
            station_id=station_id,
            **payload.model_dump(exclude_unset=True),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "id": str(st.id),
            "name": st.name,
            "code": st.code,
            "station_type": st.station_type,
            "is_default": st.is_default,
        },
        request_id=get_request_id(request),
    )


@router.delete(
    "/kitchen/stations/{station_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Stations"],
)
async def delete_station(
    station_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_STATION_MANAGE)
    try:
        await KitchenStationService(session).delete_station(
            organization_id=tenant.organization_id,
            station_id=station_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"deleted": True, "id": str(station_id)},
        request_id=get_request_id(request),
    )


@router.get(
    "/kitchen/stations/{station_id}/routes",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Kitchen — Stations"],
)
async def list_station_routes(
    station_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_DASHBOARD_READ)
    try:
        routes = await KitchenStationService(session).list_routes(
            organization_id=tenant.organization_id,
            station_id=station_id,
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data=[
            {
                "id": str(r.id),
                "station_id": str(r.station_id),
                "product_id": str(r.product_id) if r.product_id else None,
                "category_id": str(r.category_id) if r.category_id else None,
                "default_prep_seconds": r.default_prep_seconds,
            }
            for r in routes
        ],
        request_id=get_request_id(request),
    )


@router.delete(
    "/kitchen/stations/{station_id}/routes/{route_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Stations"],
)
async def delete_station_route(
    station_id: UUID,
    route_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_STATION_MANAGE)
    try:
        await KitchenStationService(session).delete_route(
            organization_id=tenant.organization_id,
            station_id=station_id,
            route_id=route_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"deleted": True, "id": str(route_id)},
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/assignments",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Kitchen — Staff"],
)
async def assign_kitchen_staff(
    payload: KitchenAssignmentRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_STAFF_ASSIGN)
    try:
        row = await KitchenStaffService(session).assign_staff(
            organization_id=tenant.organization_id,
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(row.id), "staff_user_id": str(row.staff_user_id)},
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/orders/{order_id}/serve",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Fulfillment"],
)
async def serve_dine_in_order(
    order_id: UUID,
    payload: FulfillmentHandoffRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_FULFILLMENT_SERVE)
    try:
        rec = await KitchenFulfillmentService(session).complete_handoff(
            organization_id=tenant.organization_id,
            order_id=order_id,
            fulfillment_type="DINE_IN",
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(rec.id), "fulfillment_type": rec.fulfillment_type, "status": rec.status},
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/orders/{order_id}/pickup",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Fulfillment"],
)
async def pickup_takeaway_order(
    order_id: UUID,
    payload: FulfillmentHandoffRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_FULFILLMENT_SERVE)
    try:
        rec = await KitchenFulfillmentService(session).complete_handoff(
            organization_id=tenant.organization_id,
            order_id=order_id,
            fulfillment_type="TAKEAWAY",
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(rec.id), "fulfillment_type": rec.fulfillment_type, "status": rec.status},
        request_id=get_request_id(request),
    )


@router.post(
    "/kitchen/orders/{order_id}/dispatch",
    response_model=APIResponse[dict[str, Any]],
    tags=["Kitchen — Fulfillment"],
)
async def dispatch_delivery_order(
    order_id: UUID,
    payload: FulfillmentHandoffRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.KITCHEN_FULFILLMENT_DISPATCH)
    try:
        rec = await KitchenFulfillmentService(session).complete_handoff(
            organization_id=tenant.organization_id,
            order_id=order_id,
            fulfillment_type="DELIVERY",
            actor_id=tenant.user_id,
            **payload.model_dump(),
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"id": str(rec.id), "fulfillment_type": rec.fulfillment_type, "status": rec.status},
        request_id=get_request_id(request),
    )
