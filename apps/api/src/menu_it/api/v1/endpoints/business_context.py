"""Organization switching and active business context endpoints (P03-09)."""

import contextlib
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.auth.dependencies import get_current_principal
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.database.session import get_db_session
from menu_it.schemas.common import APIResponse, ResponseMetadata
from menu_it.services.business_context_service import (
    BusinessContextError,
    BusinessContextService,
)

router = APIRouter(prefix="/me", tags=["Business Context"])


def _meta(req_id_str: str | None) -> ResponseMetadata:
    req_uuid = UUID(int=0)
    if req_id_str:
        with contextlib.suppress(ValueError):
            req_uuid = UUID(req_id_str)
    return ResponseMetadata(request_id=req_uuid)


class ActiveOrganizationSwitchRequest(BaseModel):
    organization_id: UUID


@router.get(
    "/organizations",
    response_model=APIResponse[list[dict[str, Any]]],
    summary="List Eligible Organizations for Current User",
)
async def list_my_organizations(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, Any]]]:
    """Return active organizations where the authenticated user holds an active membership."""
    svc = BusinessContextService(session)
    orgs = await svc.list_user_organizations(principal.user_id)
    return APIResponse(success=True, data=orgs, meta=_meta(x_request_id))


@router.post(
    "/active-organization",
    response_model=APIResponse[dict[str, Any]],
    summary="Switch Active Organization Context",
)
async def switch_active_organization(
    payload: ActiveOrganizationSwitchRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    """Validate membership and return scoped restaurants, branches, and role context."""
    svc = BusinessContextService(session)
    try:
        ctx = await svc.switch_active_organization(
            user_id=principal.user_id,
            organization_id=payload.organization_id,
        )
    except BusinessContextError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return APIResponse(success=True, data=ctx, meta=_meta(x_request_id))


@router.get(
    "/business-context",
    response_model=APIResponse[dict[str, Any]],
    summary="Get Current Scoped Business Context",
)
async def get_business_context(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_organization_id: Annotated[UUID | None, Header(alias="X-Organization-ID")] = None,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    """Resolve current business context from X-Organization-ID or first active membership."""
    svc = BusinessContextService(session)
    target_org_id = x_organization_id
    if target_org_id is None:
        orgs = await svc.list_user_organizations(principal.user_id)
        if not orgs:
            return APIResponse(
                success=True,
                data={
                    "active_organization": None,
                    "available_restaurants": [],
                    "available_branches": [],
                    "permissions_version": 1,
                },
                meta=_meta(x_request_id),
            )
        target_org_id = UUID(orgs[0]["id"])

    try:
        ctx = await svc.switch_active_organization(
            user_id=principal.user_id,
            organization_id=target_org_id,
        )
    except BusinessContextError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return APIResponse(success=True, data=ctx, meta=_meta(x_request_id))
