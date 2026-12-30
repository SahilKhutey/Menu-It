"""Phase 06 Digital Menu & Publishing Engine API endpoints."""

from __future__ import annotations

from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.publishing import RestaurantCustomDomain, RestaurantQRCode
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import BusinessRuleViolationError, EntityNotFoundError
from menu_it.services.publishing import PublishingService

router = APIRouter()


def _require_permission(tenant: TenantContext, permission: Permission) -> None:
    perms = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission not in perms:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Missing required permission '{permission.value}'.",
        )


def _get_cache(request: Request) -> Any:
    return getattr(request.app.state, "cache", None)


class CreateQRCodeRequest(BaseModel):
    label: str = Field(..., min_length=1, max_length=120)
    target_type: str = Field(default="restaurant")
    branch_id: UUID | None = None
    table_number: str | None = Field(default=None, max_length=40)


class BulkCreateQRCodesRequest(BaseModel):
    mode: str = Field(default="range", pattern="^(range|floor_tables)$")
    branch_id: UUID | None = None
    prefix: str = Field(default="T-", max_length=12)
    start_number: int = Field(default=1, ge=1, le=999)
    end_number: int = Field(default=10, ge=1, le=999)
    pad_width: int = Field(default=2, ge=1, le=4)


class ToggleQRCodeRequest(BaseModel):
    is_active: bool


class QRCodeResponse(BaseModel):
    id: UUID
    restaurant_id: UUID
    branch_id: UUID | None
    code: str
    label: str
    target_type: str
    table_number: str | None
    target_url: str
    scan_count: int
    is_active: bool
    created_at: str


class RegisterCustomDomainRequest(BaseModel):
    domain: str = Field(..., min_length=3, max_length=253)
    is_primary: bool = False


class VerifyCustomDomainRequest(BaseModel):
    """Empty/optional request body — DNS TXT records are resolved server-side."""


class CustomDomainResponse(BaseModel):
    id: UUID
    restaurant_id: UUID
    domain: str
    verification_token: str
    status: str
    verified_at: str | None
    last_checked_at: str | None
    failure_reason: str | None
    is_primary: bool


class PublicAnalyticsEventRequest(BaseModel):
    event_type: str = Field(..., min_length=2, max_length=40)
    branch_id: UUID | None = None
    menu_id: UUID | None = None
    label_key: str | None = Field(default=None, max_length=80)


def _serialize_qr(qr: RestaurantQRCode) -> dict[str, Any]:
    return QRCodeResponse(
        id=qr.id,
        restaurant_id=qr.restaurant_id,
        branch_id=qr.branch_id,
        code=qr.code,
        label=qr.label,
        target_type=qr.target_type,
        table_number=qr.table_number,
        target_url=qr.target_url,
        scan_count=qr.scan_count,
        is_active=qr.is_active,
        created_at=qr.created_at.isoformat(),
    ).model_dump()


def _serialize_domain(dom: RestaurantCustomDomain) -> dict[str, Any]:
    return CustomDomainResponse(
        id=dom.id,
        restaurant_id=dom.restaurant_id,
        domain=dom.domain,
        verification_token=dom.verification_token,
        status=dom.status,
        verified_at=dom.verified_at.isoformat() if dom.verified_at else None,
        last_checked_at=dom.last_checked_at.isoformat() if dom.last_checked_at else None,
        failure_reason=dom.failure_reason,
        is_primary=dom.is_primary,
    ).model_dump()


# ------------------------------------------------------------------
# Authenticated Publishing Control Center, QR Codes, Domains & Analytics
# ------------------------------------------------------------------


@router.get(
    "/restaurants/{restaurant_id}/publishing/overview",
    response_model=APIResponse[dict[str, Any]],
    tags=["Publishing Control Center"],
)
async def get_publishing_overview(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_READ)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        data = await svc.get_publishing_overview(tenant.organization_id, restaurant_id)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/restaurants/{restaurant_id}/qr-codes",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Publishing QR Codes"],
)
async def list_qr_codes(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_READ)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        rows = await svc.list_qr_codes(tenant.organization_id, restaurant_id)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(
        data=[_serialize_qr(r) for r in rows], request_id=get_request_id(request)
    )


@router.post(
    "/restaurants/{restaurant_id}/qr-codes",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Publishing QR Codes"],
)
async def create_qr_code(
    restaurant_id: UUID,
    payload: CreateQRCodeRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        qr = await svc.create_qr_code(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            actor_user_id=tenant.user_id,
            label=payload.label,
            target_type=payload.target_type,
            branch_id=payload.branch_id,
            table_number=payload.table_number,
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BusinessRuleViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return success_response(data=_serialize_qr(qr), request_id=get_request_id(request))


@router.post(
    "/restaurants/{restaurant_id}/qr-codes/bulk",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Publishing QR Codes"],
)
async def bulk_create_qr_codes(
    restaurant_id: UUID,
    payload: BulkCreateQRCodesRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    """Bulk-create table QR codes from a numeric range or active floor tables (idempotent)."""
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        result = await svc.bulk_create_qr_codes(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            actor_user_id=tenant.user_id,
            mode=payload.mode,
            branch_id=payload.branch_id,
            prefix=payload.prefix,
            start_number=payload.start_number,
            end_number=payload.end_number,
            pad_width=payload.pad_width,
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BusinessRuleViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return success_response(
        data={
            "created": [_serialize_qr(r) for r in result["created"]],
            "skipped": result["skipped"],
        },
        request_id=get_request_id(request),
    )


@router.get(
    "/restaurants/{restaurant_id}/qr-codes/{qr_id}/svg",
    tags=["Publishing QR Codes"],
)
async def download_qr_svg(
    restaurant_id: UUID,
    qr_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    box_size: int = Query(default=10, ge=4, le=20),
) -> Response:
    _require_permission(tenant, Permission.RESTAURANT_READ)
    svc = PublishingService(session)
    try:
        svg = await svc.get_qr_svg(tenant.organization_id, restaurant_id, qr_id, box_size=box_size)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(
        content=svg,
        media_type="image/svg+xml",
        headers={
            "Cache-Control": "private, max-age=86400",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get(
    "/restaurants/{restaurant_id}/qr-codes/{qr_id}/png",
    tags=["Publishing QR Codes"],
)
async def download_qr_png(
    restaurant_id: UUID,
    qr_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    box_size: int = Query(default=10, ge=4, le=20),
) -> Response:
    _require_permission(tenant, Permission.RESTAURANT_READ)
    svc = PublishingService(session)
    try:
        png_bytes = await svc.get_qr_png(
            tenant.organization_id, restaurant_id, qr_id, box_size=box_size
        )
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={
            "Cache-Control": "private, max-age=86400",
            "Content-Disposition": f'attachment; filename="qr-{qr_id}.png"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.patch(
    "/restaurants/{restaurant_id}/qr-codes/{qr_id}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Publishing QR Codes"],
)
async def toggle_qr_code(
    restaurant_id: UUID,
    qr_id: UUID,
    payload: ToggleQRCodeRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session)
    try:
        qr = await svc.set_qr_active(
            tenant.organization_id, restaurant_id, qr_id, payload.is_active
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data=_serialize_qr(qr), request_id=get_request_id(request))


@router.delete(
    "/restaurants/{restaurant_id}/qr-codes/{qr_id}",
    response_model=APIResponse[dict[str, bool]],
    tags=["Publishing QR Codes"],
)
async def delete_qr_code(
    restaurant_id: UUID,
    qr_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session)
    try:
        await svc.delete_qr_code(tenant.organization_id, restaurant_id, qr_id)
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data={"deleted": True}, request_id=get_request_id(request))


@router.get(
    "/restaurants/{restaurant_id}/custom-domains",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Custom Domains"],
)
async def list_custom_domains(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_READ)
    svc = PublishingService(session)
    try:
        rows = await svc.list_custom_domains(tenant.organization_id, restaurant_id)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(
        data=[_serialize_domain(r) for r in rows], request_id=get_request_id(request)
    )


@router.post(
    "/restaurants/{restaurant_id}/custom-domains",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
    tags=["Custom Domains"],
)
async def register_custom_domain(
    restaurant_id: UUID,
    payload: RegisterCustomDomainRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        dom = await svc.register_custom_domain(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            domain=payload.domain,
            is_primary=payload.is_primary,
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BusinessRuleViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return success_response(data=_serialize_domain(dom), request_id=get_request_id(request))


@router.post(
    "/restaurants/{restaurant_id}/custom-domains/{domain_id}/verify",
    response_model=APIResponse[dict[str, Any]],
    tags=["Custom Domains"],
)
async def verify_custom_domain(
    restaurant_id: UUID,
    domain_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    """Verify domain ownership by querying authoritative DNS TXT records server-side."""
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        dom = await svc.verify_custom_domain(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            domain_id=domain_id,
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data=_serialize_domain(dom), request_id=get_request_id(request))


@router.delete(
    "/restaurants/{restaurant_id}/custom-domains/{domain_id}",
    response_model=APIResponse[dict[str, bool]],
    tags=["Custom Domains"],
)
async def delete_custom_domain(
    restaurant_id: UUID,
    domain_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_UPDATE)
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        await svc.delete_custom_domain(tenant.organization_id, restaurant_id, domain_id)
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data={"deleted": True}, request_id=get_request_id(request))


@router.get(
    "/restaurants/{restaurant_id}/analytics/summary",
    response_model=APIResponse[dict[str, Any]],
    tags=["Publishing Analytics"],
)
async def get_publishing_analytics_summary(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    days: int = Query(default=30, ge=1, le=365),
) -> dict[str, Any]:
    _require_permission(tenant, Permission.RESTAURANT_READ)
    svc = PublishingService(session)
    try:
        summary = await svc.get_analytics_summary(tenant.organization_id, restaurant_id, days=days)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data=summary, request_id=get_request_id(request))


# ------------------------------------------------------------------
# Public Unauthenticated Storefront, QR, Domain & Analytics Routes
# ------------------------------------------------------------------


@router.get(
    "/public/storefront/{slug}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Public Publishing"],
)
async def get_public_storefront(
    slug: str,
    request: Request,
    response: Response,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    branch: str | None = Query(default=None),
) -> dict[str, Any]:
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        data = await svc.get_public_storefront(slug, branch_slug=branch)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    response.headers["Cache-Control"] = "public, s-maxage=120, stale-while-revalidate=300"
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/public/sitemap/restaurants",
    response_model=APIResponse[list[dict[str, Any]]],
    tags=["Public Publishing"],
)
async def list_public_sitemap_restaurants(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    svc = PublishingService(session)
    items = await svc.list_published_slugs()
    return success_response(data=items, request_id=get_request_id(request))


@router.get(
    "/public/qr/{code}",
    response_model=APIResponse[dict[str, Any]],
    tags=["Public Publishing"],
)
async def resolve_public_qr(
    code: str,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    svc = PublishingService(session)
    try:
        data = await svc.resolve_public_qr(code)
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/public/domains/resolve",
    response_model=APIResponse[dict[str, Any]],
    tags=["Public Publishing"],
)
async def resolve_public_domain(
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    domain: str = Query(..., min_length=3, max_length=253),
) -> dict[str, Any]:
    svc = PublishingService(session, cache=_get_cache(request))
    try:
        data = await svc.resolve_public_domain(domain)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.post(
    "/public/restaurants/{slug}/events",
    response_model=APIResponse[dict[str, bool]],
    status_code=status.HTTP_202_ACCEPTED,
    tags=["Public Publishing"],
)
async def track_public_analytics_event(
    slug: str,
    payload: PublicAnalyticsEventRequest,
    request: Request,
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> dict[str, Any]:
    svc = PublishingService(session)
    try:
        await svc.record_public_event(
            restaurant_slug=slug,
            event_type=payload.event_type,
            branch_id=payload.branch_id,
            menu_id=payload.menu_id,
            label_key=payload.label_key,
        )
        await session.commit()
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except BusinessRuleViolationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    return success_response(data={"accepted": True}, request_id=get_request_id(request))
