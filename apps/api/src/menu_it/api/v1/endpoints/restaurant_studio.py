"""Phase 04 Restaurant Studio: menu appearance, localization, branding, and live preview."""

import contextlib
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.models.restaurant_configuration import RestaurantBranding
from menu_it.database.models.restaurant_profile import RestaurantProfileRecord
from menu_it.database.session import get_db_session
from menu_it.domain.restaurant_configuration.phase04_config import (
    SUPPORTED_CURRENCIES,
    SUPPORTED_FONTS,
    SUPPORTED_LOCALES,
    SUPPORTED_TIMEZONES,
    LocalizationConfig,
    MenuAppearanceConfig,
    check_wcag_contrast,
)
from menu_it.platform.files.urls import public_file_content_url
from menu_it.schemas.common import APIResponse, ResponseMetadata
from menu_it.services.publishing import invalidate_restaurant_storefront

router = APIRouter(tags=["Restaurant Studio (Phase 04)"])


def _meta(req_id_str: str | None) -> ResponseMetadata:
    req_uuid = UUID(int=0)
    if req_id_str:
        with contextlib.suppress(ValueError):
            req_uuid = UUID(req_id_str)
    return ResponseMetadata(request_id=req_uuid)


def _require_perm(tenant: TenantContext, permission: Permission) -> None:
    allowed = ORGANIZATION_ROLE_PERMISSIONS.get(tenant.organization_role, set())
    if permission not in allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Permission '{permission.value}' required.",
        )


async def _get_or_create_branding(
    session: AsyncSession,
    organization_id: UUID,
    restaurant_id: UUID,
) -> RestaurantBranding:
    rest = (
        await session.execute(
            select(Restaurant.id).where(
                Restaurant.id == restaurant_id,
                Restaurant.organization_id == organization_id,
            )
        )
    ).scalar_one_or_none()
    if rest is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Restaurant not found in this organization.",
        )
    res = await session.execute(
        select(RestaurantBranding).where(
            RestaurantBranding.organization_id == organization_id,
            RestaurantBranding.restaurant_id == restaurant_id,
        )
    )
    branding = res.scalar_one_or_none()
    if branding is None:
        branding = RestaurantBranding(
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            theme_settings={},
        )
        session.add(branding)
        await session.flush()
    return branding


@router.get(
    "/platform/supported-locales",
    response_model=APIResponse[list[dict[str, str]]],
    summary="List Supported Platform Locales",
)
async def list_supported_locales(
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, str]]]:
    return APIResponse(success=True, data=list(SUPPORTED_LOCALES), meta=_meta(x_request_id))


@router.get(
    "/platform/supported-currencies",
    response_model=APIResponse[list[dict[str, str]]],
    summary="List Supported Platform Currencies",
)
async def list_supported_currencies(
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, str]]]:
    return APIResponse(success=True, data=list(SUPPORTED_CURRENCIES), meta=_meta(x_request_id))


@router.get(
    "/platform/supported-timezones",
    response_model=APIResponse[list[str]],
    summary="List Supported Platform Timezones",
)
async def list_supported_timezones(
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[str]]:
    return APIResponse(success=True, data=list(SUPPORTED_TIMEZONES), meta=_meta(x_request_id))


@router.get(
    "/restaurants/{restaurant_id}/menu-appearance",
    response_model=APIResponse[MenuAppearanceConfig],
    summary="Get Menu Appearance Configuration",
)
async def get_menu_appearance(
    restaurant_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuAppearanceConfig]:
    _require_perm(tenant, Permission.RESTAURANT_READ)
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    raw = (branding.theme_settings or {}).get("menu_appearance", {})
    await session.commit()
    return APIResponse(
        success=True,
        data=MenuAppearanceConfig.model_validate(raw),
        meta=_meta(x_request_id),
    )


@router.put(
    "/restaurants/{restaurant_id}/menu-appearance",
    response_model=APIResponse[MenuAppearanceConfig],
    summary="Replace Menu Appearance Configuration",
)
@router.patch(
    "/restaurants/{restaurant_id}/menu-appearance",
    response_model=APIResponse[MenuAppearanceConfig],
    summary="Update Menu Appearance Configuration",
)
async def update_menu_appearance(
    restaurant_id: UUID,
    payload: MenuAppearanceConfig,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuAppearanceConfig]:
    _require_perm(tenant, Permission.RESTAURANT_UPDATE)
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    settings = dict(branding.theme_settings or {})
    settings["menu_appearance"] = payload.model_dump(mode="json")
    branding.theme_settings = settings
    branding.revision += 1
    await session.commit()
    await invalidate_restaurant_storefront(
        session,
        getattr(request.app.state, "cache", None),
        tenant.organization_id,
        restaurant_id,
    )
    return APIResponse(success=True, data=payload, meta=_meta(x_request_id))


@router.get(
    "/restaurants/{restaurant_id}/localization",
    response_model=APIResponse[LocalizationConfig],
    summary="Get Restaurant Localization Configuration",
)
async def get_localization(
    restaurant_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[LocalizationConfig]:
    _require_perm(tenant, Permission.RESTAURANT_READ)
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    raw = (branding.theme_settings or {}).get("localization", {})
    await session.commit()
    return APIResponse(
        success=True,
        data=LocalizationConfig.model_validate(raw),
        meta=_meta(x_request_id),
    )


@router.put(
    "/restaurants/{restaurant_id}/localization",
    response_model=APIResponse[LocalizationConfig],
    summary="Replace Restaurant Localization Configuration",
)
@router.patch(
    "/restaurants/{restaurant_id}/localization",
    response_model=APIResponse[LocalizationConfig],
    summary="Update Restaurant Localization Configuration",
)
async def update_localization(
    restaurant_id: UUID,
    payload: LocalizationConfig,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[LocalizationConfig]:
    _require_perm(tenant, Permission.RESTAURANT_UPDATE)
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    settings = dict(branding.theme_settings or {})
    settings["localization"] = payload.model_dump(mode="json")
    branding.theme_settings = settings
    branding.revision += 1
    await session.commit()
    await invalidate_restaurant_storefront(
        session,
        getattr(request.app.state, "cache", None),
        tenant.organization_id,
        restaurant_id,
    )
    return APIResponse(success=True, data=payload, meta=_meta(x_request_id))


@router.post(
    "/restaurants/{restaurant_id}/branding/validate",
    response_model=APIResponse[dict[str, Any]],
    summary="Validate Restaurant Branding & Contrast",
)
async def validate_branding(
    restaurant_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.RESTAURANT_READ)
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    fg = branding.text_color or "#171717"
    bg = branding.background_color or "#ffffff"
    contrast = check_wcag_contrast(fg, bg)
    font_valid = branding.font_family is None or branding.font_family in SUPPORTED_FONTS
    await session.commit()
    return APIResponse(
        success=True,
        data={
            "valid": bool(contrast["passes_aa_large"] and font_valid),
            "contrast": contrast,
            "font_supported": font_valid,
        },
        meta=_meta(x_request_id),
    )


@router.post(
    "/restaurants/{restaurant_id}/branding/reset",
    response_model=APIResponse[dict[str, Any]],
    summary="Reset Restaurant Branding to Platform Defaults",
)
async def reset_branding(
    restaurant_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.RESTAURANT_UPDATE)
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    branding.primary_color = "#2563eb"
    branding.secondary_color = "#f5f5f5"
    branding.accent_color = "#eff6ff"
    branding.background_color = "#ffffff"
    branding.text_color = "#171717"
    branding.font_family = "Inter"
    branding.border_radius = "medium"
    branding.revision += 1
    await session.commit()
    await invalidate_restaurant_storefront(
        session,
        getattr(request.app.state, "cache", None),
        tenant.organization_id,
        restaurant_id,
    )
    return APIResponse(
        success=True,
        data={"reset": True, "revision": branding.revision},
        meta=_meta(x_request_id),
    )


@router.post(
    "/restaurants/{restaurant_id}/preview",
    response_model=APIResponse[dict[str, Any]],
    summary="Generate Authenticated Draft Preview Snapshot",
)
async def create_draft_preview(
    restaurant_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    """Return an isolated draft preview snapshot for authorized restaurant admins."""
    _require_perm(tenant, Permission.RESTAURANT_READ)

    prof_res = await session.execute(
        select(RestaurantProfileRecord).where(
            RestaurantProfileRecord.organization_id == tenant.organization_id,
            RestaurantProfileRecord.restaurant_id == restaurant_id,
        )
    )
    profile = prof_res.scalar_one_or_none()
    branding = await _get_or_create_branding(session, tenant.organization_id, restaurant_id)
    theme_settings = branding.theme_settings or {}
    await session.commit()

    return APIResponse(
        success=True,
        data={
            "preview_id": str(uuid4()),
            "restaurant_id": str(restaurant_id),
            "status": "ready",
            "expires_at": (datetime.now(UTC) + timedelta(minutes=30)).isoformat(),
            "draft": {
                "profile": {
                    "public_name": profile.public_name if profile else "Draft Restaurant",
                    "description": profile.description if profile else None,
                },
                "branding": {
                    "logo_asset_id": str(branding.logo_asset_id)
                    if branding.logo_asset_id
                    else None,
                    "cover_asset_id": str(branding.cover_asset_id)
                    if branding.cover_asset_id
                    else None,
                    "logo_url": public_file_content_url(branding.logo_asset_id, variant="display"),
                    "cover_image_url": public_file_content_url(
                        branding.cover_asset_id, variant="display"
                    ),
                    "primary_color": branding.primary_color or "#2563eb",
                    "background_color": branding.background_color or "#ffffff",
                    "text_color": branding.text_color or "#171717",
                    "font_family": branding.font_family or "Inter",
                },
                "menu_appearance": MenuAppearanceConfig.model_validate(
                    theme_settings.get("menu_appearance", {})
                ).model_dump(mode="json"),
                "localization": LocalizationConfig.model_validate(
                    theme_settings.get("localization", {})
                ).model_dump(mode="json"),
            },
        },
        meta=_meta(x_request_id),
    )
