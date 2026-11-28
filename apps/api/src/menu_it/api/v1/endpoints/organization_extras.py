"""Organization legal profile, settings, and activity history endpoints (P03-02, P03-08, P03-12)."""

import contextlib
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authorization.dependencies import require_permission
from menu_it.authorization.permissions import Permission
from menu_it.database.models.audit import OrganizationAuditEvent
from menu_it.database.models.organization_profile import (
    OrganizationProfile,
    OrganizationVerificationStatus,
)
from menu_it.database.models.settings import OrganizationSettings
from menu_it.database.session import get_db_session
from menu_it.schemas.common import APIResponse, ResponseMetadata
from menu_it.tenancy.context import TenantContext

router = APIRouter(prefix="/organizations", tags=["Organization Configuration & Activity"])


def _meta(req_id_str: str | None) -> ResponseMetadata:
    req_uuid = UUID(int=0)
    if req_id_str:
        with contextlib.suppress(ValueError):
            req_uuid = UUID(req_id_str)
    return ResponseMetadata(request_id=req_uuid)


class OrganizationProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_id: UUID
    legal_name: str | None = None
    business_type: str | None = None
    registration_number: str | None = None
    tax_identifier: str | None = None
    contact_email: str | None = None
    contact_phone: str | None = None
    website: str | None = None
    address_line_1: str | None = None
    address_line_2: str | None = None
    city: str | None = None
    state_region: str | None = None
    postal_code: str | None = None
    country_code: str = "IN"
    verification_status: OrganizationVerificationStatus


class OrganizationProfileUpdateRequest(BaseModel):
    legal_name: str | None = Field(default=None, max_length=250)
    business_type: str | None = Field(default=None, max_length=80)
    registration_number: str | None = Field(default=None, max_length=100)
    tax_identifier: str | None = Field(default=None, max_length=100)
    contact_email: str | None = Field(default=None, max_length=320)
    contact_phone: str | None = Field(default=None, max_length=30)
    website: str | None = Field(default=None, max_length=500)
    address_line_1: str | None = Field(default=None, max_length=250)
    address_line_2: str | None = Field(default=None, max_length=250)
    city: str | None = Field(default=None, max_length=120)
    state_region: str | None = Field(default=None, max_length=120)
    postal_code: str | None = Field(default=None, max_length=30)
    country_code: str | None = Field(default=None, min_length=2, max_length=2)


class OrganizationSettingsUpdateRequest(BaseModel):
    settings: dict[str, Any]


class OrganizationActivityItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_id: UUID
    actor_user_id: UUID | None = None
    event_type: str
    entity_type: str
    entity_id: str | None = None
    created_at: datetime


async def _get_or_create_profile(
    session: AsyncSession,
    organization_id: UUID,
) -> OrganizationProfile:
    res = await session.execute(
        select(OrganizationProfile).where(
            OrganizationProfile.organization_id == organization_id
        )
    )
    profile = res.scalar_one_or_none()
    if profile is None:
        profile = OrganizationProfile(organization_id=organization_id)
        session.add(profile)
        await session.flush()
    return profile


@router.get(
    "/{organization_id}/profile",
    response_model=APIResponse[OrganizationProfileResponse],
    summary="Get Organization Legal Profile",
)
async def get_organization_profile(
    tenant: Annotated[TenantContext, Depends(require_permission(Permission.ORGANIZATION_READ))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[OrganizationProfileResponse]:
    """Retrieve legal and business profile for the organization."""
    profile = await _get_or_create_profile(session, tenant.organization_id)
    await session.commit()
    await session.refresh(profile)
    return APIResponse(
        success=True,
        data=OrganizationProfileResponse.model_validate(profile),
        meta=_meta(x_request_id),
    )


@router.patch(
    "/{organization_id}/profile",
    response_model=APIResponse[OrganizationProfileResponse],
    summary="Update Organization Legal Profile",
)
@router.put(
    "/{organization_id}/profile",
    response_model=APIResponse[OrganizationProfileResponse],
    summary="Replace Organization Legal Profile",
)
async def update_organization_profile(
    payload: OrganizationProfileUpdateRequest,
    tenant: Annotated[TenantContext, Depends(require_permission(Permission.ORGANIZATION_UPDATE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[OrganizationProfileResponse]:
    """Update legal, tax, contact, and address fields for the organization."""
    profile = await _get_or_create_profile(session, tenant.organization_id)
    for field_name, value in payload.model_dump(exclude_unset=True).items():
        if isinstance(value, str):
            value = value.strip() or None
        if field_name == "country_code" and value is not None:
            value = value.upper()
        setattr(profile, field_name, value)

    await session.commit()
    await session.refresh(profile)
    return APIResponse(
        success=True,
        data=OrganizationProfileResponse.model_validate(profile),
        meta=_meta(x_request_id),
    )


@router.post(
    "/{organization_id}/profile/submit-verification",
    response_model=APIResponse[OrganizationProfileResponse],
    summary="Submit Organization Profile for Verification",
)
async def submit_organization_profile_verification(
    tenant: Annotated[TenantContext, Depends(require_permission(Permission.ORGANIZATION_UPDATE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[OrganizationProfileResponse]:
    """Transition unverified profile to pending_review."""
    profile = await _get_or_create_profile(session, tenant.organization_id)
    if profile.verification_status == OrganizationVerificationStatus.UNVERIFIED:
        profile.verification_status = OrganizationVerificationStatus.PENDING_REVIEW
    await session.commit()
    await session.refresh(profile)
    return APIResponse(
        success=True,
        data=OrganizationProfileResponse.model_validate(profile),
        meta=_meta(x_request_id),
    )


@router.get(
    "/{organization_id}/settings",
    response_model=APIResponse[dict[str, Any]],
    summary="Get Organization Default Settings",
)
async def get_organization_settings(
    tenant: Annotated[TenantContext, Depends(require_permission(Permission.ORGANIZATION_READ))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    """Retrieve organization-level default preferences."""
    res = await session.execute(
        select(OrganizationSettings).where(
            OrganizationSettings.organization_id == tenant.organization_id
        )
    )
    record = res.scalar_one_or_none()
    return APIResponse(
        success=True,
        data=dict(record.settings_payload) if record else {},
        meta=_meta(x_request_id),
    )


@router.patch(
    "/{organization_id}/settings",
    response_model=APIResponse[dict[str, Any]],
    summary="Update Organization Default Settings",
)
async def update_organization_settings(
    payload: OrganizationSettingsUpdateRequest,
    tenant: Annotated[TenantContext, Depends(require_permission(Permission.ORGANIZATION_UPDATE))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    """Merge organization-level default preferences."""
    res = await session.execute(
        select(OrganizationSettings).where(
            OrganizationSettings.organization_id == tenant.organization_id
        )
    )
    record = res.scalar_one_or_none()
    if record is None:
        record = OrganizationSettings(
            organization_id=tenant.organization_id,
            settings_payload=dict(payload.settings),
        )
        session.add(record)
    else:
        merged = dict(record.settings_payload or {})
        merged.update(payload.settings)
        record.settings_payload = merged

    await session.commit()
    await session.refresh(record)
    return APIResponse(
        success=True,
        data=dict(record.settings_payload),
        meta=_meta(x_request_id),
    )


@router.get(
    "/{organization_id}/activity",
    response_model=APIResponse[list[OrganizationActivityItem]],
    summary="List Organization Business Activity History",
)
async def list_organization_activity(
    tenant: Annotated[TenantContext, Depends(require_permission(Permission.ORGANIZATION_READ))],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    limit: Annotated[int, Query(ge=1, le=100)] = 25,
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[OrganizationActivityItem]]:
    """Return recent business audit activity for the organization."""
    stmt = (
        select(OrganizationAuditEvent)
        .where(OrganizationAuditEvent.organization_id == tenant.organization_id)
        .order_by(desc(OrganizationAuditEvent.created_at))
        .limit(limit)
    )
    res = await session.execute(stmt)
    events = res.scalars().all()
    return APIResponse(
        success=True,
        data=[OrganizationActivityItem.model_validate(e) for e in events],
        meta=_meta(x_request_id),
    )
