"""Identity endpoints for current user profile inspection and updates (FCD-05 §18)."""

import contextlib
from typing import Annotated
from uuid import UUID

from fastapi import (
    APIRouter,
    Depends,
    Header,
    HTTPException,
    status,
)
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.auth.dependencies import get_current_principal
from menu_it.auth.principal import AuthenticatedPrincipal
from menu_it.database.models.user import User
from menu_it.database.models.user_profile import UserProfile
from menu_it.database.session import get_db_session
from menu_it.identity.schemas import (
    ExtendedUserProfileResponse,
    ExtendedUserProfileUpdateRequest,
    UserProfileUpdateRequest,
    UserResponse,
)
from menu_it.schemas.common import APIResponse, ResponseMetadata

router = APIRouter(
    prefix="/identity",
    tags=["Identity"],
)


def _meta(req_id_str: str | None) -> ResponseMetadata:
    req_uuid = UUID(int=0)
    if req_id_str:
        with contextlib.suppress(ValueError):
            req_uuid = UUID(req_id_str)
    return ResponseMetadata(request_id=req_uuid)


@router.get(
    "/me",
    response_model=APIResponse[UserResponse],
    summary="Get Current User Profile",
)
async def get_current_user_profile(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[UserResponse]:
    """Retrieve safe identity profile for the currently authenticated user."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    return APIResponse(
        success=True,
        data=UserResponse.model_validate(user),
        meta=_meta(x_request_id),
    )


def _build_extended_profile(user: User, profile: UserProfile | None) -> ExtendedUserProfileResponse:
    return ExtendedUserProfileResponse(
        user_id=user.id,
        email=user.email,
        display_name=user.display_name,
        email_verified=user.email_verified,
        status=user.status,
        first_name=profile.first_name if profile else None,
        last_name=profile.last_name if profile else None,
        phone_number=profile.phone_number if profile else None,
        avatar_url=profile.avatar_url if profile else None,
        timezone=profile.timezone if profile else "UTC",
        locale=profile.locale if profile else "en-US",
        created_at=user.created_at,
        updated_at=profile.updated_at if profile else user.updated_at,
    )


@router.get(
    "/me/profile",
    response_model=APIResponse[ExtendedUserProfileResponse],
    summary="Get Extended User Profile",
)
async def get_extended_user_profile(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ExtendedUserProfileResponse]:
    """Retrieve extended personal profile and preferences for the current user."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    res = await session.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    profile = res.scalar_one_or_none()
    return APIResponse(
        success=True,
        data=_build_extended_profile(user, profile),
        meta=_meta(x_request_id),
    )


@router.patch(
    "/me/profile",
    response_model=APIResponse[ExtendedUserProfileResponse],
    summary="Update Extended User Profile",
)
async def update_extended_user_profile(
    payload: ExtendedUserProfileUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ExtendedUserProfileResponse]:
    """Update personal profile fields and preferences for the current user."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    res = await session.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    profile = res.scalar_one_or_none()
    if profile is None:
        profile = UserProfile(user_id=user.id)
        session.add(profile)

    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()
    if payload.first_name is not None:
        profile.first_name = payload.first_name.strip() or None
    if payload.last_name is not None:
        profile.last_name = payload.last_name.strip() or None
    if payload.phone_number is not None:
        profile.phone_number = payload.phone_number.strip() or None
    if payload.avatar_url is not None:
        profile.avatar_url = payload.avatar_url.strip() or None
    if payload.timezone is not None:
        profile.timezone = payload.timezone.strip()
    if payload.locale is not None:
        profile.locale = payload.locale.strip()

    await session.commit()
    await session.refresh(user)
    await session.refresh(profile)

    return APIResponse(
        success=True,
        data=_build_extended_profile(user, profile),
        meta=_meta(x_request_id),
    )


@router.patch(
    "/me",
    response_model=APIResponse[UserResponse],
    summary="Update Current User Profile",
)
async def update_current_user_profile(
    payload: UserProfileUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[UserResponse]:
    """Update non-sensitive profile attributes for the authenticated user."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()

    await session.commit()
    await session.refresh(user)

    return APIResponse(
        success=True,
        data=UserResponse.model_validate(user),
        meta=_meta(x_request_id),
    )


def _build_extended_profile(user: User, profile: UserProfile | None) -> ExtendedUserProfileResponse:
    return ExtendedUserProfileResponse(
        user_id=user.id,
        email=user.email,
        display_name=user.display_name,
        email_verified=user.email_verified,
        status=user.status,
        first_name=profile.first_name if profile else None,
        last_name=profile.last_name if profile else None,
        phone_number=profile.phone_number if profile else None,
        avatar_url=profile.avatar_url if profile else None,
        timezone=profile.timezone if profile else "UTC",
        locale=profile.locale if profile else "en-US",
        created_at=user.created_at,
        updated_at=profile.updated_at if profile else user.updated_at,
    )


@router.get(
    "/me/profile",
    response_model=APIResponse[ExtendedUserProfileResponse],
    summary="Get Extended User Profile",
)
async def get_extended_user_profile(
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ExtendedUserProfileResponse]:
    """Retrieve extended personal profile and preferences for the current user."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    res = await session.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    profile = res.scalar_one_or_none()
    return APIResponse(
        success=True,
        data=_build_extended_profile(user, profile),
        meta=_meta(x_request_id),
    )


@router.patch(
    "/me/profile",
    response_model=APIResponse[ExtendedUserProfileResponse],
    summary="Update Extended User Profile",
)
async def update_extended_user_profile(
    payload: ExtendedUserProfileUpdateRequest,
    principal: Annotated[AuthenticatedPrincipal, Depends(get_current_principal)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ExtendedUserProfileResponse]:
    """Update personal profile fields and preferences for the current user."""
    user = await session.get(User, principal.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User account not found.",
        )

    res = await session.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    profile = res.scalar_one_or_none()
    if profile is None:
        profile = UserProfile(user_id=user.id)
        session.add(profile)

    if payload.display_name is not None:
        user.display_name = payload.display_name.strip()
    if payload.first_name is not None:
        profile.first_name = payload.first_name.strip() or None
    if payload.last_name is not None:
        profile.last_name = payload.last_name.strip() or None
    if payload.phone_number is not None:
        profile.phone_number = payload.phone_number.strip() or None
    if payload.avatar_url is not None:
        profile.avatar_url = payload.avatar_url.strip() or None
    if payload.timezone is not None:
        profile.timezone = payload.timezone.strip()
    if payload.locale is not None:
        profile.locale = payload.locale.strip()

    await session.commit()
    await session.refresh(user)
    await session.refresh(profile)

    return APIResponse(
        success=True,
        data=_build_extended_profile(user, profile),
        meta=_meta(x_request_id),
    )
