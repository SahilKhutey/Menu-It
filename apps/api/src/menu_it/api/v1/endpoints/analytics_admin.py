"""Phase 12 Business Intelligence, Platform Admin, Integrations, Webhooks, Exports & Audit APIs."""

from __future__ import annotations

import base64
import re
from datetime import UTC, date, datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.authentication import get_authenticated_principal
from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.api.exceptions.responses import success_response
from menu_it.api.schemas.common import APIResponse
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.analytics_admin import (
    ComplianceDataRequest,
    IntegrationProvider,
    PlatformIncident,
    ReportExportJob,
    TenantIntegration,
    WebhookEndpoint,
)
from menu_it.database.models.audit import OrganizationAuditEvent
from menu_it.database.models.branch import Branch
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_profile import OrganizationProfile
from menu_it.database.models.payments import Subscription, SubscriptionInvoice, SubscriptionPlan
from menu_it.database.models.platform import (
    PlatformMembership,
    PlatformMembershipStatus,
    PlatformRole,
)
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.models.security_audit import SecurityAuditEventModel
from menu_it.database.models.user import User, UserStatus
from menu_it.database.session import get_db_session
from menu_it.domain.base.errors import EntityNotFoundError
from menu_it.services.analytics_admin import (
    AnalyticsAdminError,
    IntegrationAndWebhookService,
    PlatformAdminService,
    RestaurantAnalyticsService,
)
from menu_it.services.billing import SubscriptionBillingService

router = APIRouter()


def _require_org_permission(tenant: TenantContext, permission: Permission) -> None:
    perms = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission not in perms:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Missing permission: {permission.value}",
        )


async def _require_platform_admin(
    principal: AuthenticatedPrincipal, session: AsyncSession
) -> PlatformMembership:
    membership = (
        await session.execute(
            select(PlatformMembership).where(
                PlatformMembership.user_id == principal.user_id,
                PlatformMembership.status == PlatformMembershipStatus.ACTIVE,
                PlatformMembership.role == PlatformRole.PLATFORM_ADMIN,
            )
        )
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform administrator access required.",
        )
    return membership


def _handle_p12_error(exc: AnalyticsAdminError) -> HTTPException:
    status_code = 403 if exc.code == "BRANCH_ACCESS_DENIED" else 400
    if exc.code in {"TENANT_NOT_FOUND", "CONN_NOT_FOUND", "DELIVERY_NOT_FOUND"}:
        status_code = 404
    return HTTPException(status_code=status_code, detail={"code": exc.code, "message": exc.message})


class TenantActionIn(BaseModel):
    reason: str = Field(min_length=3)


class IntegrationConnectIn(BaseModel):
    provider_key: str
    connection_name: str
    credentials: dict[str, str]
    configuration: dict[str, Any] = Field(default_factory=dict)


class IntegrationSyncIn(BaseModel):
    operation: str = "SYNC_ORDERS"
    idempotency_key: str
    payload: dict[str, Any] = Field(default_factory=dict)


class WebhookEndpointIn(BaseModel):
    name: str
    target_url: str
    events: list[str] = Field(default_factory=lambda: ["order.completed"])


class ExportRequestIn(BaseModel):
    report_type: str = Field(default="DAILY_SALES", pattern="^[A-Z0-9_]{1,64}$")
    format: str = Field(default="CSV", pattern="^(CSV|XLSX|PDF)$")


class ComplianceRequestIn(BaseModel):
    subject_user_id: UUID
    request_type: str = Field(pattern="^(DATA_ACCESS|DELETION|ANONYMIZATION)$")
    organization_id: UUID | None = None
    reason: str | None = None


class IncidentCreateIn(BaseModel):
    title: str
    severity: str = "MEDIUM"
    component: str
    summary: str


# ---------------------------------------------------------------------------
# Restaurant BI & Operations (/restaurant/analytics/*, exports, webhooks)
# ---------------------------------------------------------------------------


@router.get("/restaurant/analytics/overview", response_model=APIResponse[dict[str, Any]])
async def get_restaurant_analytics_overview(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    branch_id: UUID | None = Query(default=None),
    start_date: date | None = Query(default=None, alias="from"),
    end_date: date | None = Query(default=None, alias="to"),
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.ANALYTICS_READ)
    try:
        data = await RestaurantAnalyticsService(session).get_overview(
            organization_id=tenant.organization_id,
            branch_ids=[branch_id] if branch_id else None,
            start_date=start_date,
            end_date=end_date,
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.get("/restaurant/analytics/sales", response_model=APIResponse[dict[str, Any]])
async def get_restaurant_sales_analytics(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.ANALYTICS_READ)
    data = await RestaurantAnalyticsService(session).get_sales_breakdown(
        organization_id=tenant.organization_id
    )
    return success_response(data=data, request_id=get_request_id(request))


@router.get("/restaurant/analytics/products", response_model=APIResponse[list[dict[str, Any]]])
async def get_restaurant_product_analytics(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_org_permission(tenant, Permission.ANALYTICS_READ)
    data = await RestaurantAnalyticsService(session).get_product_performance(
        organization_id=tenant.organization_id
    )
    return success_response(data=data, request_id=get_request_id(request))


@router.get(
    "/restaurant/analytics/branches/compare", response_model=APIResponse[list[dict[str, Any]]]
)
async def compare_restaurant_branches(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    branch_ids: list[UUID] | None = Query(default=None),
) -> APIResponse[list[dict[str, Any]]]:
    _require_org_permission(tenant, Permission.ANALYTICS_READ)
    try:
        data = await RestaurantAnalyticsService(session).get_branch_comparison(
            organization_id=tenant.organization_id, branch_ids=branch_ids
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(data=data, request_id=get_request_id(request))


@router.get("/restaurant/integrations", response_model=APIResponse[list[dict[str, Any]]])
async def list_restaurant_integrations(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_org_permission(tenant, Permission.INTEGRATIONS_MANAGE)
    rows = list(
        (
            await session.execute(
                select(TenantIntegration).where(
                    TenantIntegration.organization_id == tenant.organization_id
                )
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "connection_name": r.connection_name,
                "connection_status": r.connection_status,
                "external_account_id": r.external_account_id,
                "last_sync_at": r.last_sync_at.isoformat() if r.last_sync_at else None,
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/integrations/connect",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def connect_restaurant_integration(
    payload: IntegrationConnectIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.INTEGRATIONS_MANAGE)
    try:
        conn = await IntegrationAndWebhookService(session).connect_integration(
            organization_id=tenant.organization_id,
            provider_key=payload.provider_key,
            connection_name=payload.connection_name,
            credentials=payload.credentials,
            configuration=payload.configuration,
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={
            "id": str(conn.id),
            "connection_name": conn.connection_name,
            "connection_status": conn.connection_status,
            "external_account_id": conn.external_account_id,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/integrations/{integration_id}/sync",
    response_model=APIResponse[dict[str, Any]],
)
async def sync_restaurant_integration(
    integration_id: UUID,
    payload: IntegrationSyncIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.INTEGRATIONS_MANAGE)
    try:
        job = await IntegrationAndWebhookService(session).sync_integration(
            organization_id=tenant.organization_id,
            integration_id=integration_id,
            operation=payload.operation,
            idempotency_key=payload.idempotency_key,
            payload=payload.payload,
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={"job_id": str(job.id), "status": job.status, "operation": job.operation},
        request_id=get_request_id(request),
    )


@router.get("/restaurant/webhooks", response_model=APIResponse[list[dict[str, Any]]])
async def list_restaurant_webhooks(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_org_permission(tenant, Permission.WEBHOOKS_MANAGE)
    rows = list(
        (
            await session.execute(
                select(WebhookEndpoint).where(
                    WebhookEndpoint.organization_id == tenant.organization_id
                )
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {"id": str(r.id), "name": r.name, "target_url": r.target_url, "status": r.status}
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/webhooks",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_restaurant_webhook(
    payload: WebhookEndpointIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.WEBHOOKS_MANAGE)
    try:
        ep = await IntegrationAndWebhookService(session).register_webhook_endpoint(
            organization_id=tenant.organization_id,
            name=payload.name,
            target_url=payload.target_url,
            events=payload.events,
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={
            "id": str(ep.id),
            "name": ep.name,
            "target_url": ep.target_url,
            "status": ep.status,
            "signing_secret": ep.signing_secret_reference,
        },
        request_id=get_request_id(request),
    )


@router.delete(
    "/restaurant/webhooks/{endpoint_id}",
    response_model=APIResponse[dict[str, bool]],
)
async def delete_restaurant_webhook(
    endpoint_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, bool]]:
    _require_org_permission(tenant, Permission.WEBHOOKS_MANAGE)
    ep = await session.get(WebhookEndpoint, endpoint_id)
    if not ep or ep.organization_id != tenant.organization_id:
        raise HTTPException(status_code=404, detail="Webhook endpoint not found.")
    await session.delete(ep)
    await session.commit()
    return success_response(data={"deleted": True}, request_id=get_request_id(request))


@router.post(
    "/restaurant/webhooks/{endpoint_id}/test",
    response_model=APIResponse[dict[str, Any]],
)
async def test_restaurant_webhook(
    endpoint_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.WEBHOOKS_MANAGE)
    ep = await session.get(WebhookEndpoint, endpoint_id)
    if not ep or ep.organization_id != tenant.organization_id:
        raise HTTPException(status_code=404, detail="Webhook endpoint not found.")
    try:
        delivery = await IntegrationAndWebhookService(session).dispatch_webhook_event(
            organization_id=tenant.organization_id,
            endpoint=ep,
            event_type="webhook.test",
            payload={"endpoint_id": str(ep.id), "message": "Menu-It connectivity test"},
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={
            "id": str(delivery.id),
            "status": delivery.status,
            "response_status_code": delivery.response_code,
            "last_error": delivery.response_summary,
        },
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/webhooks/deliveries/{delivery_id}/replay",
    response_model=APIResponse[dict[str, Any]],
)
async def replay_restaurant_webhook_delivery(
    delivery_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.WEBHOOKS_MANAGE)
    try:
        d = await IntegrationAndWebhookService(session).replay_webhook_delivery(
            organization_id=tenant.organization_id, delivery_id=delivery_id
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={"id": str(d.id), "status": d.status, "attempt_number": d.attempt_number},
        request_id=get_request_id(request),
    )


@router.get("/restaurant/reports/exports", response_model=APIResponse[list[dict[str, Any]]])
async def list_restaurant_exports(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_org_permission(tenant, Permission.ANALYTICS_EXPORT)
    jobs = list(
        (
            await session.execute(
                select(ReportExportJob)
                .where(ReportExportJob.organization_id == tenant.organization_id)
                .order_by(ReportExportJob.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(j.id),
                "report_type": j.report_type,
                "format": j.format,
                "status": j.status,
                "row_count": j.row_count,
                "expires_at": j.expires_at.isoformat(),
            }
            for j in jobs
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/restaurant/reports/exports",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_restaurant_export(
    payload: ExportRequestIn,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    _require_org_permission(tenant, Permission.ANALYTICS_EXPORT)
    job = await IntegrationAndWebhookService(session).create_sales_export(
        organization_id=tenant.organization_id,
        requested_by=tenant.user_id,
        report_type=payload.report_type,
        fmt=payload.format,
    )
    return success_response(
        data={
            "id": str(job.id),
            "report_type": job.report_type,
            "format": job.format,
            "status": job.status,
            "row_count": job.row_count,
        },
        request_id=get_request_id(request),
    )


@router.get("/restaurant/reports/exports/{export_id}/download")
async def download_restaurant_export(
    export_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    _require_org_permission(tenant, Permission.ANALYTICS_EXPORT)
    job = await session.get(ReportExportJob, export_id)
    if not job or job.organization_id != tenant.organization_id:
        raise HTTPException(status_code=404, detail="Export job not found.")
    expires_at = (
        job.expires_at.replace(tzinfo=UTC)
        if job.expires_at.tzinfo is None
        else job.expires_at.astimezone(UTC)
    )
    if expires_at < datetime.now(UTC):
        raise HTTPException(status_code=410, detail="Export download link has expired.")
    raw = job.content_text or ""
    if raw.startswith("b64:"):
        content: bytes | str = base64.b64decode(raw[4:].encode("ascii"))
    else:
        content = raw
    fmt = (job.format or "CSV").upper()
    media_map = {
        "CSV": "text/csv",
        "XLSX": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "PDF": "application/pdf",
    }
    ext = fmt.lower()
    safe_name = re.sub(r"[^a-z0-9_-]", "_", (job.report_type or "export").lower())[:64] or "export"
    return Response(
        content=content,
        media_type=media_map.get(fmt, "application/octet-stream"),
        headers={
            "Content-Disposition": f'attachment; filename="{safe_name}.{ext}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/restaurant/audit/events", response_model=APIResponse[list[dict[str, Any]]])
async def list_restaurant_audit_events(
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    _require_org_permission(tenant, Permission.AUDIT_READ)
    rows = list(
        (
            await session.execute(
                select(OrganizationAuditEvent)
                .where(OrganizationAuditEvent.organization_id == tenant.organization_id)
                .order_by(OrganizationAuditEvent.created_at.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "action": r.action,
                "resource_type": r.resource_type,
                "resource_id": r.resource_id,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


# ---------------------------------------------------------------------------
# Platform Super-Admin Routes (/platform-admin/*)
# ---------------------------------------------------------------------------


@router.get("/platform-admin/overview", response_model=APIResponse[dict[str, Any]])
async def get_platform_admin_overview(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    data = await PlatformAdminService(session).get_overview()
    return success_response(data=data, request_id=get_request_id(request))


@router.get("/platform-admin/tenants", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_tenants(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    stmt = select(Organization).order_by(Organization.created_at.desc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(Organization.name.ilike(pat), Organization.slug.ilike(pat)))
    orgs = list((await session.execute(stmt.offset(offset).limit(limit))).scalars().all())
    return success_response(
        data=[
            {
                "id": str(o.id),
                "name": o.name,
                "slug": o.slug,
                "status": o.status.value,
                "created_at": o.created_at.isoformat(),
            }
            for o in orgs
        ],
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/restaurants", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_restaurants(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    stmt = select(Restaurant).order_by(Restaurant.created_at.desc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(Restaurant.name.ilike(pat), Restaurant.slug.ilike(pat)))
    rows = list((await session.execute(stmt.offset(offset).limit(limit))).scalars().all())
    return success_response(
        data=[
            {
                "id": str(r.id),
                "organization_id": str(r.organization_id),
                "name": r.name,
                "slug": r.slug,
                "cuisine_type": r.cuisine_type,
                "timezone": r.timezone,
                "status": r.status.value,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/branches", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_branches(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    stmt = select(Branch).order_by(Branch.created_at.desc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(Branch.name.ilike(pat), Branch.slug.ilike(pat)))
    rows = list((await session.execute(stmt.offset(offset).limit(limit))).scalars().all())
    return success_response(
        data=[
            {
                "id": str(b.id),
                "organization_id": str(b.organization_id),
                "restaurant_id": str(b.restaurant_id),
                "name": b.name,
                "slug": b.slug,
                "city": b.city,
                "country_code": b.country_code,
                "timezone": b.timezone,
                "status": b.status.value,
                "created_at": b.created_at.isoformat(),
            }
            for b in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/tenants/{tenant_id}/suspend", response_model=APIResponse[dict[str, Any]]
)
async def suspend_platform_tenant(
    tenant_id: UUID,
    payload: TenantActionIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    try:
        org = await PlatformAdminService(session).suspend_or_reactivate_tenant(
            organization_id=tenant_id,
            target_status=OrganizationStatus.SUSPENDED,
            reason=payload.reason,
            actor_user_id=principal.user_id,
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={"id": str(org.id), "status": org.status.value},
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/tenants/{tenant_id}/reactivate", response_model=APIResponse[dict[str, Any]]
)
async def reactivate_platform_tenant(
    tenant_id: UUID,
    payload: TenantActionIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    try:
        org = await PlatformAdminService(session).suspend_or_reactivate_tenant(
            organization_id=tenant_id,
            target_status=OrganizationStatus.ACTIVE,
            reason=payload.reason,
            actor_user_id=principal.user_id,
        )
    except AnalyticsAdminError as exc:
        raise _handle_p12_error(exc) from exc
    return success_response(
        data={"id": str(org.id), "status": org.status.value},
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/subscriptions", response_model=APIResponse[dict[str, Any]])
async def get_platform_subscriptions_overview(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    summary = await PlatformAdminService(session).get_subscription_mrr_summary()
    plans = list((await session.execute(select(SubscriptionPlan))).scalars().all())
    subs = list((await session.execute(select(Subscription).limit(50))).scalars().all())
    return success_response(
        data={
            "mrr_summary": summary,
            "plans": [
                {
                    "id": str(p.id),
                    "plan_code": p.plan_code,
                    "name": p.name,
                    "price_minor": p.price_minor,
                    "currency_code": p.currency_code,
                }
                for p in plans
            ],
            "subscriptions": [
                {
                    "id": str(s.id),
                    "organization_id": str(s.organization_id),
                    "status": s.status,
                }
                for s in subs
            ],
        },
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/incidents", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_incidents(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    rows = list(
        (
            await session.execute(
                select(PlatformIncident).order_by(PlatformIncident.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(i.id),
                "title": i.title,
                "severity": i.severity,
                "status": i.status,
                "component": i.component,
                "created_at": i.created_at.isoformat(),
            }
            for i in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/incidents",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_platform_incident(
    payload: IncidentCreateIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    inc = PlatformIncident(
        title=payload.title,
        severity=payload.severity,
        status="OPEN",
        component=payload.component,
        summary=payload.summary,
        opened_by=principal.user_id,
    )
    session.add(inc)
    await session.commit()
    await session.refresh(inc)
    return success_response(
        data={"id": str(inc.id), "title": inc.title, "status": inc.status},
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/audit/events", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_audit_events(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    rows = list(
        (
            await session.execute(
                select(SecurityAuditEventModel)
                .order_by(SecurityAuditEventModel.occurred_at.desc())
                .limit(50)
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "event_type": r.event_type,
                "outcome": r.outcome,
                "resource_type": r.resource_type,
                "action": r.action,
                "occurred_at": r.occurred_at.isoformat(),
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/compliance/data-requests",
    status_code=status.HTTP_201_CREATED,
    response_model=APIResponse[dict[str, Any]],
)
async def create_compliance_data_request(
    payload: ComplianceRequestIn,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    req = ComplianceDataRequest(
        organization_id=payload.organization_id,
        subject_user_id=payload.subject_user_id,
        request_type=payload.request_type,
        status="OPEN",
        requested_by=principal.user_id,
        reason=payload.reason,
    )
    session.add(req)
    await session.commit()
    await session.refresh(req)
    return success_response(
        data={"id": str(req.id), "request_type": req.request_type, "status": req.status},
        request_id=get_request_id(request),
    )


@router.get(
    "/platform-admin/integration-providers", response_model=APIResponse[list[dict[str, Any]]]
)
async def list_integration_providers(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    rows = list((await session.execute(select(IntegrationProvider))).scalars().all())
    return success_response(
        data=[
            {
                "id": str(p.id),
                "provider_key": p.provider_key,
                "name": p.name,
                "category": p.category,
                "status": p.status,
            }
            for p in rows
        ],
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/users", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_users(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    q: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    stmt = select(User).order_by(User.created_at.desc())
    if q and q.strip():
        pat = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.email.ilike(pat), User.display_name.ilike(pat)))
    users = list((await session.execute(stmt.offset(offset).limit(limit))).scalars().all())
    return success_response(
        data=[
            {
                "id": str(u.id),
                "email": u.email,
                "display_name": u.display_name,
                "status": u.status.value,
                "email_verified": u.email_verified,
                "created_at": u.created_at.isoformat(),
            }
            for u in users
        ],
        request_id=get_request_id(request),
    )


@router.post("/platform-admin/users/{user_id}/suspend", response_model=APIResponse[dict[str, Any]])
async def suspend_platform_user(
    user_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.status = UserStatus.SUSPENDED
    await session.commit()
    return success_response(
        data={"id": str(user.id), "status": user.status.value},
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/users/{user_id}/reactivate", response_model=APIResponse[dict[str, Any]]
)
async def reactivate_platform_user(
    user_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    user.status = UserStatus.ACTIVE
    await session.commit()
    return success_response(
        data={"id": str(user.id), "status": user.status.value},
        request_id=get_request_id(request),
    )


@router.patch("/platform-admin/incidents/{incident_id}", response_model=APIResponse[dict[str, Any]])
async def update_platform_incident(
    incident_id: UUID,
    payload: dict[str, Any],
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    inc = await session.get(PlatformIncident, incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found.")
    new_status = str(payload.get("status", "")).upper()
    if new_status:
        if new_status not in {"OPEN", "INVESTIGATING", "MITIGATED", "RESOLVED"}:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail=f"Invalid incident status: {new_status}",
            )
        inc.status = new_status
        if new_status == "RESOLVED":
            inc.resolved_at = datetime.now(UTC)
    if "summary" in payload and isinstance(payload["summary"], str):
        inc.summary = payload["summary"][:2000]
    await session.commit()
    return success_response(
        data={"id": str(inc.id), "title": inc.title, "status": inc.status},
        request_id=get_request_id(request),
    )


@router.get(
    "/platform-admin/compliance/data-requests",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def list_compliance_data_requests(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    rows = list(
        (
            await session.execute(
                select(ComplianceDataRequest)
                .order_by(ComplianceDataRequest.created_at.desc())
                .limit(100)
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(r.id),
                "organization_id": str(r.organization_id) if r.organization_id else None,
                "subject_user_id": str(r.subject_user_id) if r.subject_user_id else None,
                "request_type": r.request_type,
                "status": r.status,
                "reason": r.reason,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ],
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/compliance/data-requests/{req_id}/process",
    response_model=APIResponse[dict[str, Any]],
)
async def process_compliance_data_request(
    req_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    req = await session.get(ComplianceDataRequest, req_id)
    if not req:
        raise HTTPException(status_code=404, detail="Compliance request not found.")
    req.status = "COMPLETED"
    req.completed_at = datetime.now(UTC)
    await session.commit()
    return success_response(
        data={"id": str(req.id), "status": req.status},
        request_id=get_request_id(request),
    )


@router.post(
    "/platform-admin/organizations/{org_id}/verify",
    response_model=APIResponse[dict[str, Any]],
)
async def verify_platform_organization(
    org_id: UUID,
    payload: dict[str, Any],
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    profile = (
        await session.execute(
            select(OrganizationProfile).where(OrganizationProfile.organization_id == org_id)
        )
    ).scalar_one_or_none()
    if profile is None:
        raise HTTPException(status_code=404, detail="Organization profile not found.")
    decision = str(payload.get("status", "VERIFIED")).upper()
    if decision not in {"VERIFIED", "REJECTED", "PENDING_REVIEW"}:
        raise HTTPException(status_code=422, detail="Invalid verification decision.")
    profile.verification_status = decision
    await session.commit()
    return success_response(
        data={"organization_id": str(org_id), "verification_status": profile.verification_status},
        request_id=get_request_id(request),
    )


@router.get("/platform-admin/invoices", response_model=APIResponse[list[dict[str, Any]]])
async def list_platform_invoices(
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[list[dict[str, Any]]]:
    await _require_platform_admin(principal, session)
    rows = list(
        (
            await session.execute(
                select(SubscriptionInvoice)
                .order_by(SubscriptionInvoice.issued_at.desc())
                .limit(100)
            )
        )
        .scalars()
        .all()
    )
    return success_response(
        data=[
            {
                "id": str(inv.id),
                "organization_id": str(inv.organization_id),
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
    "/platform-admin/invoices/{invoice_id}/mark-paid",
    response_model=APIResponse[dict[str, Any]],
)
async def mark_platform_invoice_paid(
    invoice_id: UUID,
    request: Request,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_authenticated_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> APIResponse[dict[str, Any]]:
    await _require_platform_admin(principal, session)
    try:
        inv = await SubscriptionBillingService(session).settle_invoice(invoice_id)
    except EntityNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    await session.commit()
    return success_response(
        data={"id": str(inv.id), "status": inv.status},
        request_id=get_request_id(request),
    )
