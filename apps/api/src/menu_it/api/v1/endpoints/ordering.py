"""Phase 08 Ordering & Cart Management API endpoints."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Annotated, Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.notification import NotificationModel
from menu_it.database.models.ordering import (
    Order,
    OrderDeliveryAddress,
    OrderItem,
    OrderItemCustomization,
)
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.restaurant_configuration import RestaurantOperationalSetting
from menu_it.database.models.table_operations import DiningTable
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.ordering.rules import OrderStatus
from menu_it.platform.realtime.broker import branch_event_broker
from menu_it.services.kitchen import KitchenQueueService
from menu_it.services.ordering import (
    CartService,
    CheckoutService,
    OrderLifecycleService,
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


async def _notify_org_operators(
    session: AsyncSession,
    *,
    organization_id: UUID,
    notification_type: str,
    title: str,
    body: str,
    payload: dict[str, Any] | None = None,
) -> None:
    """Create in-app notifications for active owner/admin/manager members."""
    res = await session.execute(
        select(OrganizationMembership.user_id).where(
            OrganizationMembership.organization_id == organization_id,
            OrganizationMembership.status == MembershipStatus.ACTIVE,
            OrganizationMembership.role.in_(
                [OrganizationRole.OWNER, OrganizationRole.ADMIN, OrganizationRole.MANAGER]
            ),
        )
    )
    now = datetime.now(UTC)
    for user_id in res.scalars().all():
        session.add(
            NotificationModel(
                id=uuid4(),
                organization_id=organization_id,
                recipient_user_id=user_id,
                type=notification_type,
                title=title,
                body=body,
                payload=payload,
                created_at=now,
            )
        )


# ------------------------------------------------------------------
# Request Schemas
# ------------------------------------------------------------------


class CreateCartRequest(BaseModel):
    branch_id: UUID
    locale: str | None = "en"


class AddonSelectionInput(BaseModel):
    addon_id: UUID
    quantity: int = Field(default=1, ge=1, le=20)


class AddCartItemRequest(BaseModel):
    product_id: UUID
    quantity: int = Field(default=1, ge=1, le=50)
    variant_option_ids: list[UUID] = Field(default_factory=list)
    addon_selections: list[AddonSelectionInput] = Field(default_factory=list)
    special_instructions: str | None = Field(default=None, max_length=500)


class UpdateCartItemRequest(BaseModel):
    quantity: int = Field(..., ge=1, le=50)


class DeliveryAddressInput(BaseModel):
    recipient_name: str = Field(..., min_length=1, max_length=150)
    recipient_phone: str = Field(..., min_length=5, max_length=30)
    address_line_1: str = Field(..., min_length=1, max_length=255)
    address_line_2: str | None = None
    city: str = Field(..., min_length=1, max_length=100)
    postal_code: str | None = None
    country_code: str = "IN"


class CheckoutValidateRequest(BaseModel):
    cart_id: UUID
    order_type: str
    table_id: UUID | None = None
    dining_session_id: UUID | None = None
    delivery_address: DeliveryAddressInput | None = None


class CheckoutSubmitRequest(BaseModel):
    cart_id: UUID
    order_type: str
    table_id: UUID | None = None
    dining_session_id: UUID | None = None
    customer_name: str | None = Field(default=None, max_length=150)
    customer_phone: str | None = Field(default=None, max_length=30)
    customer_email: str | None = Field(default=None, max_length=255)
    customer_notes: str | None = Field(default=None, max_length=500)
    delivery_address: DeliveryAddressInput | None = None
    promotion_code: str | None = Field(default=None, max_length=50)


class OrderStatusActionRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=255)
    expected_version: int | None = None


class CreateModificationRequest(BaseModel):
    modification_type: str = Field(..., min_length=2, max_length=30)
    adjustment_total_minor: int = 0
    reason: str | None = None


def _ser_order(o: Order) -> dict[str, Any]:
    return {
        "id": str(o.id),
        "branch_id": str(o.branch_id),
        "order_number": o.order_number,
        "order_type": o.order_type,
        "order_status": o.order_status,
        "payment_status": o.payment_status,
        "fulfillment_status": o.fulfillment_status,
        "currency_code": o.currency_code,
        "subtotal_minor": o.subtotal_minor,
        "discount_minor": o.discount_minor,
        "tax_minor": o.tax_minor,
        "grand_total_minor": o.grand_total_minor,
        "table_id": str(o.table_id) if o.table_id else None,
        "dining_session_id": str(o.dining_session_id) if o.dining_session_id else None,
        "customer_name": o.customer_name,
        "customer_notes": o.customer_notes,
        "submitted_at": o.submitted_at.isoformat(),
        "version": o.version,
    }


# ------------------------------------------------------------------
# Customer & Guest Cart Endpoints (P08-01, P08-02)
# ------------------------------------------------------------------


@router.post(
    "/carts",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Ordering — Carts"],
)
async def create_cart(
    payload: CreateCartRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    try:
        cart, guest_token = await CartService(session).create_cart(
            branch_id=payload.branch_id,
            locale=payload.locale,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "cart_id": str(cart.id),
            "branch_id": str(cart.branch_id),
            "currency_code": cart.currency_code,
            "guest_token": guest_token,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/carts/{cart_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Carts"],
)
async def get_cart(
    cart_id: UUID,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    guest_token: str | None = Header(default=None, alias="X-Guest-Token"),
) -> dict[str, Any]:
    try:
        data = await CartService(session).get_cart_summary(cart_id=cart_id, guest_token=guest_token)
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.post(
    "/carts/{cart_id}/items",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Ordering — Carts"],
)
async def add_cart_item(
    cart_id: UUID,
    payload: AddCartItemRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    guest_token: str | None = Header(default=None, alias="X-Guest-Token"),
) -> dict[str, Any]:
    try:
        item = await CartService(session).add_item(
            cart_id=cart_id,
            product_id=payload.product_id,
            quantity=payload.quantity,
            variant_option_ids=payload.variant_option_ids,
            addon_selections=[(a.addon_id, a.quantity) for a in payload.addon_selections],
            special_instructions=payload.special_instructions,
            guest_token=guest_token,
        )
        summary = await CartService(session).get_cart_summary(
            cart_id=cart_id, guest_token=guest_token
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={"added_item_id": str(item.id), "cart": summary},
        request_id=get_request_id(request),
    )


@router.patch(
    "/carts/{cart_id}/items/{item_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Carts"],
)
async def update_cart_item(
    cart_id: UUID,
    item_id: UUID,
    payload: UpdateCartItemRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    guest_token: str | None = Header(default=None, alias="X-Guest-Token"),
) -> dict[str, Any]:
    try:
        await CartService(session).update_item_quantity(
            cart_id=cart_id,
            item_id=item_id,
            quantity=payload.quantity,
            guest_token=guest_token,
        )
        summary = await CartService(session).get_cart_summary(
            cart_id=cart_id, guest_token=guest_token
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=summary, request_id=get_request_id(request))


@router.delete(
    "/carts/{cart_id}/items/{item_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Carts"],
)
async def remove_cart_item(
    cart_id: UUID,
    item_id: UUID,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    guest_token: str | None = Header(default=None, alias="X-Guest-Token"),
) -> dict[str, Any]:
    try:
        await CartService(session).remove_item(
            cart_id=cart_id, item_id=item_id, guest_token=guest_token
        )
        summary = await CartService(session).get_cart_summary(
            cart_id=cart_id, guest_token=guest_token
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=summary, request_id=get_request_id(request))


# ------------------------------------------------------------------
# Checkout Validation, Submission & Tracking (P08-03..06, P08-09, P08-10, P08-12)
# ------------------------------------------------------------------


@router.post(
    "/checkout/validate",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Checkout"],
)
async def validate_checkout(
    payload: CheckoutValidateRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    guest_token: str | None = Header(default=None, alias="X-Guest-Token"),
) -> dict[str, Any]:
    try:
        data = await CheckoutService(session).validate_checkout(
            cart_id=payload.cart_id,
            order_type=payload.order_type,
            guest_token=guest_token,
            table_id=payload.table_id,
            dining_session_id=payload.dining_session_id,
            delivery_address=payload.delivery_address.model_dump()
            if payload.delivery_address
            else None,
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.post(
    "/checkout/submit",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Ordering — Checkout"],
)
async def submit_checkout(
    payload: CheckoutSubmitRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    idempotency_key: str = Header(..., alias="Idempotency-Key"),
    guest_token: str | None = Header(default=None, alias="X-Guest-Token"),
) -> dict[str, Any]:
    try:
        data = await CheckoutService(session).submit_order(
            cart_id=payload.cart_id,
            order_type=payload.order_type,
            idempotency_key=idempotency_key,
            guest_token=guest_token,
            table_id=payload.table_id,
            dining_session_id=payload.dining_session_id,
            customer_name=payload.customer_name,
            customer_phone=payload.customer_phone,
            customer_email=payload.customer_email,
            customer_notes=payload.customer_notes,
            delivery_address=payload.delivery_address.model_dump()
            if payload.delivery_address
            else None,
            promotion_code=payload.promotion_code,
        )
        ingested_ticket = None
        order_id_raw = data.get("order_id")
        if order_id_raw:
            order_uuid = UUID(str(order_id_raw))
            order_obj = await session.get(Order, order_uuid)
            if order_obj is not None and order_obj.order_status == OrderStatus.SUBMITTED.value:
                ops_res = await session.execute(
                    select(RestaurantOperationalSetting).where(
                        RestaurantOperationalSetting.organization_id == order_obj.organization_id,
                        RestaurantOperationalSetting.restaurant_id == order_obj.restaurant_id,
                    )
                )
                ops = ops_res.scalar_one_or_none()
                if ops is not None and ops.auto_accept_orders:
                    order_obj = await OrderLifecycleService(session).transition_order(
                        organization_id=order_obj.organization_id,
                        order_id=order_obj.id,
                        target_status=OrderStatus.ACCEPTED.value,
                        actor_id=None,
                        expected_version=order_obj.version,
                        reason="Auto-accepted by restaurant settings",
                    )
                    ingested_ticket = await KitchenQueueService(session).ingest_accepted_order(
                        organization_id=order_obj.organization_id,
                        order_id=order_obj.id,
                        event_id=f"order-accepted:{order_obj.id}",
                    )
                    data["order_status"] = order_obj.order_status
                total_display = f"{order_obj.currency_code} {order_obj.grand_total_minor / 100:.2f}"
                label = (
                    f"Auto-accepted order {order_obj.order_number}"
                    if ingested_ticket is not None
                    else f"New order {order_obj.order_number}"
                )
                await _notify_org_operators(
                    session,
                    organization_id=order_obj.organization_id,
                    notification_type="order.submitted",
                    title=label,
                    body=(
                        f"{order_obj.order_type.replace('_', ' ')} · "
                        f"{order_obj.customer_name or 'Guest'} · {total_display}"
                    ),
                    payload={"order_id": str(order_obj.id), "branch_id": str(order_obj.branch_id)},
                )
        await session.commit()
        if ingested_ticket is not None:
            await branch_event_broker.publish(
                "kitchen",
                ingested_ticket.branch_id,
                "ticket_ingested",
                {
                    "ticket_id": str(ingested_ticket.id),
                    "order_id": str(ingested_ticket.order_id),
                    "ticket_number": ingested_ticket.ticket_number,
                    "status": ingested_ticket.status,
                },
            )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/orders/{order_id}/tracking",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Tracking"],
)
async def track_order(
    order_id: UUID,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    token: str | None = Query(default=None),
) -> dict[str, Any]:
    try:
        data = await OrderLifecycleService(session).get_tracking(
            order_id=order_id, tracking_token=token
        )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


# ------------------------------------------------------------------
# Restaurant Order Management Board (P08-07, P08-08, P08-11)
# ------------------------------------------------------------------


@router.get(
    "/restaurant/orders",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Ordering — Restaurant Operations"],
)
async def list_restaurant_orders(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    branch_id: UUID = Query(...),
    status_filter: str | None = Query(default=None),
) -> dict[str, Any]:
    _require_permission(tenant, Permission.ORDER_READ)
    rows = await OrderLifecycleService(session).list_branch_orders(
        tenant.organization_id, branch_id, status_filter=status_filter
    )
    return success_response(data=[_ser_order(r) for r in rows], request_id=get_request_id(request))


async def _run_order_transition(
    *,
    order_id: UUID,
    target_status: OrderStatus,
    perm: Permission,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: TenantContext,
    session: AsyncSession,
) -> dict[str, Any]:
    _require_permission(tenant, perm)
    try:
        order = await OrderLifecycleService(session).transition_order(
            organization_id=tenant.organization_id,
            order_id=order_id,
            target_status=target_status.value,
            actor_id=tenant.user_id,
            expected_version=payload.expected_version,
            reason=payload.reason,
        )
        ingested_ticket = None
        if target_status == OrderStatus.ACCEPTED:
            ingested_ticket = await KitchenQueueService(session).ingest_accepted_order(
                organization_id=tenant.organization_id,
                order_id=order.id,
                event_id=f"order-accepted:{order.id}",
            )
        if target_status in {OrderStatus.CANCELLED, OrderStatus.REJECTED}:
            await _notify_org_operators(
                session,
                organization_id=tenant.organization_id,
                notification_type=f"order.{target_status.value.lower()}",
                title=f"Order {order.order_number} {target_status.value.lower()}",
                body=payload.reason or f"Marked {target_status.value.lower()} by staff.",
                payload={"order_id": str(order.id), "branch_id": str(order.branch_id)},
            )
        await session.commit()
        if ingested_ticket is not None:
            await branch_event_broker.publish(
                "kitchen",
                ingested_ticket.branch_id,
                "ticket_ingested",
                {
                    "ticket_id": str(ingested_ticket.id),
                    "order_id": str(ingested_ticket.order_id),
                    "ticket_number": ingested_ticket.ticket_number,
                    "status": ingested_ticket.status,
                },
            )
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=_ser_order(order), request_id=get_request_id(request))


@router.post(
    "/restaurant/orders/{order_id}/accept",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def accept_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.ACCEPTED,
        perm=Permission.ORDER_ACCEPT,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/reject",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def reject_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.REJECTED,
        perm=Permission.ORDER_REJECT,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/prepare",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def prepare_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.PREPARING,
        perm=Permission.ORDER_PREPARE,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/ready",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def mark_order_ready(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.READY,
        perm=Permission.ORDER_READY,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/serve",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def serve_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.SERVED,
        perm=Permission.ORDER_SERVE,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/dispatch",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def dispatch_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.DISPATCHED,
        perm=Permission.ORDER_DISPATCH,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/complete",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def complete_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.COMPLETED,
        perm=Permission.ORDER_COMPLETE,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/cancel",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def cancel_order(
    order_id: UUID,
    payload: OrderStatusActionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    return await _run_order_transition(
        order_id=order_id,
        target_status=OrderStatus.CANCELLED,
        perm=Permission.ORDER_CANCEL,
        payload=payload,
        request=request,
        tenant=tenant,
        session=session,
    )


@router.post(
    "/restaurant/orders/{order_id}/modifications",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Ordering — Restaurant Operations"],
)
async def create_order_modification(
    order_id: UUID,
    payload: CreateModificationRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.ORDER_MODIFY)
    try:
        mod = await OrderLifecycleService(session).create_modification(
            organization_id=tenant.organization_id,
            order_id=order_id,
            modification_type=payload.modification_type,
            adjustment_total_minor=payload.adjustment_total_minor,
            reason=payload.reason,
            requested_by=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "modification_id": str(mod.id),
            "order_id": str(mod.order_id),
            "previous_total_minor": mod.previous_total_minor,
            "new_total_minor": mod.new_total_minor,
            "status": mod.status,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/orders/{order_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Ordering — Restaurant Operations"],
)
async def get_restaurant_order_detail(
    order_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.ORDER_READ)
    res = await session.execute(
        select(Order).where(Order.id == order_id, Order.organization_id == tenant.organization_id)
    )
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    data = _ser_order(order)
    data["customer_phone"] = order.customer_phone
    data["customer_email"] = order.customer_email
    data["table_code"] = None
    if order.table_id is not None:
        tbl = await session.get(DiningTable, order.table_id)
        if tbl is not None and tbl.organization_id == tenant.organization_id:
            data["table_code"] = tbl.table_code

    items_res = await session.execute(
        select(OrderItem)
        .where(OrderItem.order_id == order.id, OrderItem.organization_id == tenant.organization_id)
        .order_by(OrderItem.created_at.asc())
    )
    items = list(items_res.scalars().all())
    item_ids = [it.id for it in items]
    customizations_by_item: dict[UUID, list[dict[str, Any]]] = {}
    if item_ids:
        cust_res = await session.execute(
            select(OrderItemCustomization).where(
                OrderItemCustomization.order_item_id.in_(item_ids),
                OrderItemCustomization.organization_id == tenant.organization_id,
            )
        )
        for c in cust_res.scalars().all():
            customizations_by_item.setdefault(c.order_item_id, []).append(
                {
                    "id": str(c.id),
                    "customization_type": c.customization_type,
                    "option_name": c.option_name,
                    "quantity": c.quantity,
                    "total_price_minor": c.total_price_minor,
                }
            )
    data["items"] = [
        {
            "id": str(it.id),
            "product_name": it.product_name,
            "quantity": it.quantity,
            "final_unit_price_minor": it.final_unit_price_minor,
            "line_subtotal_minor": it.line_subtotal_minor,
            "tax_amount_minor": it.tax_amount_minor,
            "notes": it.notes,
            "customizations": customizations_by_item.get(it.id, []),
        }
        for it in items
    ]
    addr_res = await session.execute(
        select(OrderDeliveryAddress).where(
            OrderDeliveryAddress.order_id == order.id,
            OrderDeliveryAddress.organization_id == tenant.organization_id,
        )
    )
    addr = addr_res.scalar_one_or_none()
    data["delivery_address"] = (
        {
            "recipient_name": addr.recipient_name,
            "recipient_phone": addr.recipient_phone,
            "address_line_1": addr.address_line_1,
            "address_line_2": addr.address_line_2,
            "locality": addr.locality,
            "city": addr.city,
            "postal_code": addr.postal_code,
            "country_code": addr.country_code,
        }
        if addr is not None
        else None
    )
    return success_response(data=data, request_id=get_request_id(request))
