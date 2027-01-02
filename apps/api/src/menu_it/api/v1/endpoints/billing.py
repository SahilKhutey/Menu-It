"""Phase 09 Menu-It SaaS Subscription Billing API endpoints."""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import BusinessRuleViolationError, EntityNotFoundError
from menu_it.services.billing import SubscriptionBillingService

router = APIRouter()


def _require_permission(tenant: TenantContext, permission: Permission) -> None:
    perms = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission not in perms:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Missing required permission '{permission.value}'.",
        )


class SubscribePlanRequest(BaseModel):
    plan_code: str = Field(..., min_length=2, max_length=40)


@router.get(
    "/billing/plans",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["SaaS Billing"],
)
async def list_subscription_plans(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    plans = await SubscriptionBillingService(session).list_plans()
    await session.commit()
    return success_response(
        data=[
            {
                "id": str(p.id),
                "plan_code": p.plan_code,
                "name": p.name,
                "description": p.description,
                "billing_interval": p.billing_interval,
                "price_minor": p.price_minor,
                "currency_code": p.currency_code,
                "trial_days": p.trial_days,
                "entitlements": p.entitlements_json,
            }
            for p in plans
        ],
        request_id=get_request_id(request),
    )


@router.get(
    "/billing/subscription",
    response_model=APIResponse[dict[str, Any] | None],
    tags=["SaaS Billing"],
)
async def get_organization_subscription(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.BILLING_READ)
    sub = await SubscriptionBillingService(session).get_organization_subscription(
        tenant.organization_id
    )
    if sub is None:
        return success_response(data=None, request_id=get_request_id(request))
    return success_response(
        data={
            "id": str(sub.id),
            "plan_id": str(sub.plan_id),
            "status": sub.status,
            "current_period_start": sub.current_period_start.isoformat(),
            "current_period_end": sub.current_period_end.isoformat(),
            "cancel_at_period_end": sub.cancel_at_period_end,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/billing/subscription",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["SaaS Billing"],
)
async def create_organization_subscription(
    payload: SubscribePlanRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.BILLING_MANAGE)
    try:
        sub = await SubscriptionBillingService(session).subscribe(
            organization_id=tenant.organization_id,
            plan_code=payload.plan_code,
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(
        data={
            "id": str(sub.id),
            "plan_id": str(sub.plan_id),
            "status": sub.status,
            "current_period_end": sub.current_period_end.isoformat(),
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/billing/subscription/cancel",
    response_model=APIResponse[dict[str, Any]],
    tags=["SaaS Billing"],
)
async def cancel_organization_subscription(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.BILLING_MANAGE)
    try:
        sub = await SubscriptionBillingService(session).cancel_subscription(tenant.organization_id)
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BusinessRuleViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return success_response(
        data={"id": str(sub.id), "status": sub.status},
        request_id=get_request_id(request),
    )


@router.get(
    "/billing/invoices",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["SaaS Billing"],
)
async def list_subscription_invoices(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.BILLING_READ)
    rows = await SubscriptionBillingService(session).list_invoices(tenant.organization_id)
    return success_response(
        data=[
            {
                "id": str(inv.id),
                "invoice_number": inv.invoice_number,
                "amount_minor": inv.amount_minor,
                "currency_code": inv.currency_code,
                "status": inv.status,
                "issued_at": inv.issued_at.isoformat(),
            }
            for inv in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/billing/invoices/{invoice_id}/confirm-payment",
    response_model=APIResponse[dict[str, Any]],
    tags=["SaaS Billing"],
)
async def confirm_subscription_invoice_payment(
    invoice_id: str,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    """Confirm invoice settlement in sandbox mode; production requires admin or gateway webhook."""
    from uuid import UUID

    from menu_it.core.config import get_settings

    _require_permission(tenant, Permission.BILLING_MANAGE)
    cfg = get_settings()
    if cfg.app_env == "production" or cfg.payment_gateway_mode == "live":
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=(
                "Invoice settlement requires verified payment gateway confirmation "
                "or platform admin approval."
            ),
        )
    try:
        inv = await SubscriptionBillingService(session).settle_invoice(
            UUID(invoice_id), organization_id=tenant.organization_id
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return success_response(
        data={"id": str(inv.id), "invoice_number": inv.invoice_number, "status": inv.status},
        request_id=get_request_id(request),
    )
