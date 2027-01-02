"""Phase 09 Customer Payments, Webhooks, Cash, Refunds, Tax, Invoices & Finance API endpoints."""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.authentication import get_optional_principal
from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.core.config import settings
from menu_it.database.models.ordering import Order
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.database.models.payments import (
    Invoice,
    LedgerTransaction,
    PaymentIntent,
    ReconciliationRun,
    Refund,
    TaxRule,
)
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import (
    BusinessRuleViolationError,
    ConcurrencyConflictError,
    EntityNotFoundError,
)
from menu_it.domain.ordering.rules import hash_token
from menu_it.services.payments import (
    FinanceAndInvoiceService,
    PaymentService,
    RefundService,
    WebhookService,
    get_payment_provider,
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


class InitiatePaymentRequest(BaseModel):
    method_category: str = Field(default="UPI", max_length=30)
    provider: str = Field(default=settings.payment_provider, max_length=40)
    return_url: str = Field(default_factory=lambda: settings.public_web_base_url, max_length=500)


class CashCollectionRequest(BaseModel):
    amount_minor: int = Field(..., gt=0)
    notes: str | None = Field(default=None, max_length=500)


class RefundRequestSchema(BaseModel):
    amount_minor: int = Field(..., gt=0)
    reason: str = Field(..., min_length=2, max_length=255)
    reason_code: str = Field(default="CUSTOMER_REQUEST", max_length=50)


class TaxRuleCreateRequest(BaseModel):
    branch_id: UUID | None = None
    tax_name: str = Field(..., min_length=1, max_length=100)
    tax_code: str = Field(..., min_length=1, max_length=40)
    rate_basis_points: int = Field(..., ge=0, le=10000)
    inclusive: bool = False


class ReconciliationRunRequest(BaseModel):
    branch_id: UUID
    provider: str = Field(default="razorpay", max_length=40)
    provider_records: list[dict[str, Any]] = Field(default_factory=list)


# ------------------------------------------------------------------
# Customer Payment Initiation, Verification & Signed Webhooks
# ------------------------------------------------------------------


async def _authorize_order_payment_access(
    session: AsyncSession,
    order: Order,
    principal: AuthenticatedPrincipal | None,
    guest_token: str | None,
    tracking_token: str | None,
) -> None:
    if (
        guest_token
        and order.guest_session_hash
        and order.guest_session_hash == hash_token(guest_token)
    ):
        return
    if (
        tracking_token
        and order.tracking_token_hash
        and order.tracking_token_hash == hash_token(tracking_token)
    ):
        return
    if principal is not None:
        if order.customer_id and order.customer_id == principal.user_id:
            return
        membership = (
            await session.execute(
                select(OrganizationMembership.id).where(
                    OrganizationMembership.organization_id == order.organization_id,
                    OrganizationMembership.user_id == principal.user_id,
                    OrganizationMembership.status == MembershipStatus.ACTIVE,
                )
            )
        ).scalar_one_or_none()
        if membership is not None:
            return
    if principal is None and not guest_token and not tracking_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication, X-Guest-Token, or X-Tracking-Token is required.",
        )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Access denied for this order payment.",
    )


@router.post(
    "/orders/{order_id}/payments",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Payments"],
)
async def initiate_order_payment(
    order_id: UUID,
    payload: InitiatePaymentRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    idempotency_key: str = Header(..., alias="Idempotency-Key"),
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)] = None,
    x_guest_token: Annotated[str | None, Header(alias="X-Guest-Token")] = None,
    x_tracking_token: Annotated[str | None, Header(alias="X-Tracking-Token")] = None,
) -> dict[str, Any]:
    order = await session.get(Order, order_id)
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found.")
    await _authorize_order_payment_access(
        session, order, principal, x_guest_token, x_tracking_token
    )
    try:
        data = await PaymentService(session).initiate_payment(
            order_id=order_id,
            method_category=payload.method_category,
            provider_name=payload.provider,
            idempotency_key=idempotency_key,
            return_url=payload.return_url,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/payments/{payment_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Payments"],
)
async def get_payment_status(
    payment_id: UUID,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)] = None,
    x_guest_token: Annotated[str | None, Header(alias="X-Guest-Token")] = None,
    x_tracking_token: Annotated[str | None, Header(alias="X-Tracking-Token")] = None,
) -> dict[str, Any]:
    intent = await session.get(PaymentIntent, payment_id)
    if intent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    order = await session.get(Order, intent.order_id)
    if order is not None:
        await _authorize_order_payment_access(
            session, order, principal, x_guest_token, x_tracking_token
        )
    return success_response(
        data={
            "payment_id": str(intent.id),
            "order_id": str(intent.order_id),
            "amount_minor": intent.amount_minor,
            "captured_amount_minor": intent.captured_amount_minor,
            "currency_code": intent.currency_code,
            "status": intent.status,
            "provider": intent.provider,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/payments/{payment_id}/verify",
    response_model=APIResponse[dict[str, Any]],
    tags=["Payments"],
)
async def verify_payment_with_provider(
    payment_id: UUID,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    principal: Annotated[AuthenticatedPrincipal | None, Depends(get_optional_principal)] = None,
    x_guest_token: Annotated[str | None, Header(alias="X-Guest-Token")] = None,
    x_tracking_token: Annotated[str | None, Header(alias="X-Tracking-Token")] = None,
) -> dict[str, Any]:
    intent = await session.get(PaymentIntent, payment_id)
    if intent is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    order = await session.get(Order, intent.order_id)
    if order is not None:
        await _authorize_order_payment_access(
            session, order, principal, x_guest_token, x_tracking_token
        )
    provider = get_payment_provider(intent.provider)
    res = await provider.fetch_payment(intent.provider_order_id or str(intent.id))
    if res.status == "succeeded" and intent.status in {"created", "pending"}:
        await PaymentService(session).confirm_payment_success(
            payment_intent=intent, provider_transaction_id=res.provider_payment_id
        )
        await session.commit()
    return success_response(
        data={"payment_id": str(intent.id), "status": intent.status},
        request_id=get_request_id(request),
    )


@router.post(
    "/webhooks/payments/{provider}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Payments — Webhooks"],
)
async def receive_payment_webhook(
    provider: str,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    raw_body = await request.body()
    headers = dict(request.headers.items())
    try:
        data = await WebhookService(session).handle_webhook(
            provider_name=provider,
            raw_body=raw_body,
            headers=headers,
        )
        await session.commit()
    except BusinessRuleViolationError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=str(exc)) from exc
    except Exception as exc:
        _handle_error(exc)
    return success_response(data=data, request_id=get_request_id(request))


# ------------------------------------------------------------------
# Restaurant Cash, Refunds, Tax Rules, Invoices, Ledger & Reconciliation
# ------------------------------------------------------------------


@router.post(
    "/restaurant/orders/{order_id}/cash-collection",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Restaurant Finance"],
)
async def confirm_cash_collection(
    order_id: UUID,
    payload: CashCollectionRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.PAYMENT_CASH_COLLECT)
    try:
        cc = await PaymentService(session).collect_cash(
            organization_id=tenant.organization_id,
            order_id=order_id,
            cashier_user_id=tenant.user_id,
            amount_minor=payload.amount_minor,
            notes=payload.notes,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "collection_id": str(cc.id),
            "collection_reference": cc.collection_reference,
            "amount_minor": cc.amount_minor,
            "status": cc.status,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/payments/{payment_id}/refunds",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Restaurant Finance — Refunds"],
)
async def request_refund(
    payment_id: UUID,
    payload: RefundRequestSchema,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.REFUND_REQUEST)
    try:
        rf = await RefundService(session).request_refund(
            organization_id=tenant.organization_id,
            payment_intent_id=payment_id,
            amount_minor=payload.amount_minor,
            reason=payload.reason,
            reason_code=payload.reason_code,
            actor_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "refund_id": str(rf.id),
            "amount_minor": rf.amount_minor,
            "status": rf.status,
            "reason": rf.reason,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/refunds",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Restaurant Finance — Refunds"],
)
async def list_refunds(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.REFUND_READ)
    res = await session.execute(
        select(Refund)
        .where(Refund.organization_id == tenant.organization_id)
        .order_by(Refund.created_at.desc())
    )
    items = [
        {
            "id": str(r.id),
            "payment_intent_id": str(r.payment_intent_id),
            "amount_minor": r.amount_minor,
            "currency_code": r.currency_code,
            "reason": r.reason,
            "status": r.status,
            "created_at": r.created_at.isoformat(),
        }
        for r in res.scalars().all()
    ]
    return success_response(data=items, request_id=get_request_id(request))


@router.post(
    "/restaurant/refunds/{refund_id}/approve",
    response_model=APIResponse[dict[str, Any]],
    tags=["Restaurant Finance — Refunds"],
)
async def approve_refund(
    refund_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.REFUND_APPROVE)
    try:
        rf = await RefundService(session).approve_refund(
            organization_id=tenant.organization_id,
            refund_id=refund_id,
            approver_id=tenant.user_id,
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "refund_id": str(rf.id),
            "status": rf.status,
            "provider_refund_id": rf.provider_refund_id,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/tax-rules",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Restaurant Finance — Tax & Invoices"],
)
async def list_tax_rules(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.FINANCE_READ)
    res = await session.execute(
        select(TaxRule).where(TaxRule.organization_id == tenant.organization_id)
    )
    return success_response(
        data=[
            {
                "id": str(t.id),
                "tax_name": t.tax_name,
                "tax_code": t.tax_code,
                "rate_basis_points": t.rate_basis_points,
                "inclusive": t.inclusive,
                "is_active": t.is_active,
            }
            for t in res.scalars().all()
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/tax-rules",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Restaurant Finance — Tax & Invoices"],
)
async def create_tax_rule(
    payload: TaxRuleCreateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.FINANCE_RECONCILE)
    try:
        rule = await FinanceAndInvoiceService(session).create_tax_rule(
            organization_id=tenant.organization_id, **payload.model_dump()
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "id": str(rule.id),
            "tax_code": rule.tax_code,
            "rate_basis_points": rule.rate_basis_points,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/orders/{order_id}/invoice",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Restaurant Finance — Tax & Invoices"],
)
async def issue_order_invoice(
    order_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.INVOICE_CREATE)
    try:
        inv = await FinanceAndInvoiceService(session).issue_order_invoice(
            organization_id=tenant.organization_id, order_id=order_id
        )
        await session.commit()
    except Exception as exc:
        _handle_error(exc)
    return success_response(
        data={
            "id": str(inv.id),
            "invoice_number": inv.invoice_number,
            "grand_total_minor": inv.grand_total_minor,
            "currency_code": inv.currency_code,
            "status": inv.status,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/invoices",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Restaurant Finance — Tax & Invoices"],
)
async def list_invoices(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.INVOICE_READ)
    res = await session.execute(
        select(Invoice)
        .where(Invoice.organization_id == tenant.organization_id)
        .order_by(Invoice.issued_at.desc())
    )
    return success_response(
        data=[
            {
                "id": str(inv.id),
                "invoice_number": inv.invoice_number,
                "order_id": str(inv.order_id),
                "customer_name_snapshot": inv.customer_name_snapshot,
                "grand_total_minor": inv.grand_total_minor,
                "currency_code": inv.currency_code,
                "status": inv.status,
                "issued_at": inv.issued_at.isoformat(),
            }
            for inv in res.scalars().all()
        ],
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/finance/summary",
    response_model=APIResponse[dict[str, Any]],
    tags=["Restaurant Finance"],
)
async def get_finance_summary(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.FINANCE_READ)
    data = await FinanceAndInvoiceService(session).get_finance_summary(tenant.organization_id)
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/restaurant/finance/payments",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Restaurant Finance"],
)
async def list_restaurant_payments(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    branch_id: UUID | None = Query(default=None),
) -> dict[str, Any]:
    _require_permission(tenant, Permission.PAYMENT_READ)
    stmt = select(PaymentIntent).where(PaymentIntent.organization_id == tenant.organization_id)
    if branch_id is not None:
        stmt = stmt.where(PaymentIntent.branch_id == branch_id)
    res = await session.execute(stmt.order_by(PaymentIntent.created_at.desc()))
    return success_response(
        data=[
            {
                "id": str(p.id),
                "order_id": str(p.order_id),
                "provider": p.provider,
                "method_category": p.method_category,
                "amount_minor": p.amount_minor,
                "captured_amount_minor": p.captured_amount_minor,
                "currency_code": p.currency_code,
                "status": p.status,
                "created_at": p.created_at.isoformat(),
            }
            for p in res.scalars().all()
        ],
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/finance/ledger",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Restaurant Finance"],
)
async def list_ledger_transactions(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.FINANCE_READ)
    res = await session.execute(
        select(LedgerTransaction)
        .where(LedgerTransaction.organization_id == tenant.organization_id)
        .order_by(LedgerTransaction.posted_at.desc())
    )
    return success_response(
        data=[
            {
                "id": str(tx.id),
                "transaction_reference": tx.transaction_reference,
                "source_type": tx.source_type,
                "description": tx.description,
                "currency_code": tx.currency_code,
                "status": tx.status,
                "posted_at": tx.posted_at.isoformat(),
            }
            for tx in res.scalars().all()
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/finance/reconciliation",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Restaurant Finance"],
)
async def run_reconciliation(
    payload: ReconciliationRunRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.FINANCE_RECONCILE)
    run = await FinanceAndInvoiceService(session).run_reconciliation(
        organization_id=tenant.organization_id,
        branch_id=payload.branch_id,
        provider=payload.provider,
        provider_records=payload.provider_records,
    )
    await session.commit()
    return success_response(
        data={
            "run_id": str(run.id),
            "provider": run.provider,
            "records_processed": run.records_processed,
            "matched_count": run.matched_count,
            "exception_count": run.exception_count,
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurant/finance/reconciliation",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Restaurant Finance"],
)
async def list_reconciliation_runs(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.FINANCE_READ)
    res = await session.execute(
        select(ReconciliationRun)
        .where(ReconciliationRun.organization_id == tenant.organization_id)
        .order_by(ReconciliationRun.started_at.desc())
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "provider": r.provider,
                "status": r.status,
                "records_processed": r.records_processed,
                "matched_count": r.matched_count,
                "exception_count": r.exception_count,
                "started_at": r.started_at.isoformat(),
            }
            for r in res.scalars().all()
        ],
        request_id=get_request_id(request),
    )
