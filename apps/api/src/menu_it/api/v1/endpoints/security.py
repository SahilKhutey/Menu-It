"""Account security dashboard endpoints (P02-09)."""

import contextlib
from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.auth.dependencies import get_current_principal
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.database.models.security_audit import SecurityAuditEventModel
from menu_it.database.models.user import User, UserStatus
from menu_it.database.session import get_db_session
from menu_it.schemas.common import APIResponse, ResponseMetadata
from menu_it.sessions.service import SessionService

router = APIRouter(prefix="/security", tags=["Account Security"])


def _meta(req_id_str: str | None) -> ResponseMetadata:
    req_uuid = UUID(int=0)
    if req_id_str:
        with contextlib.suppress(ValueError):
            req_uuid = UUID(req_id_str)
    return ResponseMetadata(request_id=req_uuid)


class SecurityEventResponse(BaseModel):
    """Sanitized security audit event for user account visibility."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    event_id: UUID
    occurred_at: datetime
    event_type: str
    outcome: str
    resource_type: str
    action: str
    source_ip: str | None = None
    user_agent: str | None = None


@router.get(
    "/events",
    response_model=APIResponse[list[SecurityEventResponse]],
    summary="List Account Security Events",
)
async def list_account_security_events(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[SecurityEventResponse]]:
    """Return recent security audit events for the authenticated user."""
    stmt = (
        select(SecurityAuditEventModel)
        .where(SecurityAuditEventModel.actor_user_id == principal.user_id)
        .order_by(desc(SecurityAuditEventModel.occurred_at))
        .limit(limit)
    )
    result = await session.execute(stmt)
    events = result.scalars().all()
    return APIResponse(
        success=True,
        data=[SecurityEventResponse.model_validate(e) for e in events],
        meta=_meta(x_request_id),
    )


@router.get(
    "/login-history",
    response_model=APIResponse[list[SecurityEventResponse]],
    summary="List Account Login History",
)
async def list_login_history(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[SecurityEventResponse]]:
    """Return recent authentication events for the authenticated user."""
    stmt = (
        select(SecurityAuditEventModel)
        .where(
            SecurityAuditEventModel.actor_user_id == principal.user_id,
            SecurityAuditEventModel.event_type.ilike("%auth%"),
        )
        .order_by(desc(SecurityAuditEventModel.occurred_at))
        .limit(limit)
    )
    result = await session.execute(stmt)
    events = result.scalars().all()
    return APIResponse(
        success=True,
        data=[SecurityEventResponse.model_validate(e) for e in events],
        meta=_meta(x_request_id),
    )


@router.post(
    "/account/deactivation",
    response_model=APIResponse[dict[str, str]],
    summary="Deactivate Own Account",
)
async def deactivate_account(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    """Deactivate the authenticated user's account and revoke all active sessions."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    user.status = UserStatus.DEACTIVATED
    session_svc = SessionService(session)
    await session_svc.revoke_all_user_sessions(user.id)
    await session.commit()

    return APIResponse(
        success=True,
        data={"message": "Account deactivated and all active sessions revoked."},
        meta=_meta(x_request_id),
    )
