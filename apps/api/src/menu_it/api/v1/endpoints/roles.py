"""Configurable RBAC role and permission management endpoints (P02-06)."""

import contextlib
from datetime import datetime
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authorization.dependencies import require_permission
from menu_it.authorization.permissions import Permission
from menu_it.authorization.rbac_service import (
    InvalidScopeError,
    RBACService,
    RoleNotFoundError,
    SystemRoleProtectedError,
)
from menu_it.database.models.rbac import RoleScope
from menu_it.database.session import get_db_session
from menu_it.schemas.common import APIResponse, ResponseMetadata
from menu_it.tenancy.context import TenantContext

router = APIRouter(tags=["Roles & Permissions"])


def _meta(req_id_str: str | None) -> ResponseMetadata:
    req_uuid = UUID(int=0)
    if req_id_str:
        with contextlib.suppress(ValueError):
            req_uuid = UUID(req_id_str)
    return ResponseMetadata(request_id=req_uuid)


class PermissionCatalogItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    resource: str
    action: str
    description: str | None = None


class RoleResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    slug: str
    description: str | None = None
    scope_type: RoleScope
    is_system: bool
    organization_id: UUID | None = None
    created_at: datetime
    updated_at: datetime


class RoleCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    slug: str = Field(min_length=2, max_length=100, pattern=r"^[a-z0-9_-]+$")
    description: str | None = Field(default=None, max_length=500)
    scope_type: RoleScope = RoleScope.ORGANIZATION


class RoleUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    description: str | None = Field(default=None, max_length=500)


class RolePermissionsUpdateRequest(BaseModel):
    permissions: list[str]


class UserRoleAssignRequest(BaseModel):
    role_id: UUID
    restaurant_id: UUID | None = None
    branch_id: UUID | None = None


class UserRoleAssignmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    role_id: UUID
    scope_type: RoleScope
    organization_id: UUID | None = None
    restaurant_id: UUID | None = None
    branch_id: UUID | None = None


@router.get(
    "/permissions",
    response_model=APIResponse[list[PermissionCatalogItem]],
    summary="List Permission Catalog",
)
async def list_permissions(
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[PermissionCatalogItem]]:
    """List all registered fine-grained permissions."""
    _ = tenant
    svc = RBACService(session)
    records = await svc.ensure_catalog_seeded()
    await session.commit()
    return APIResponse(
        success=True,
        data=[PermissionCatalogItem.model_validate(r) for r in records],
        meta=_meta(x_request_id),
    )


@router.get(
    "/roles",
    response_model=APIResponse[list[RoleResponse]],
    summary="List Roles in Organization",
)
async def list_roles(
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[RoleResponse]]:
    """List system and custom roles available in the organization."""
    svc = RBACService(session)
    roles = await svc.list_roles(tenant.organization_id)
    return APIResponse(
        success=True,
        data=[RoleResponse.model_validate(r) for r in roles],
        meta=_meta(x_request_id),
    )


@router.post(
    "/roles",
    response_model=APIResponse[RoleResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create Custom Role",
)
async def create_role(
    payload: RoleCreateRequest,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[RoleResponse]:
    """Create a custom role scoped to the organization."""
    svc = RBACService(session)
    try:
        role = await svc.create_role(
            organization_id=tenant.organization_id,
            name=payload.name,
            slug=payload.slug,
            scope_type=payload.scope_type,
            description=payload.description,
        )
        await session.commit()
        await session.refresh(role)
    except InvalidScopeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc

    return APIResponse(
        success=True,
        data=RoleResponse.model_validate(role),
        meta=_meta(x_request_id),
    )


@router.get(
    "/roles/{role_id}",
    response_model=APIResponse[RoleResponse],
    summary="Get Role Details",
)
async def get_role(
    role_id: UUID,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[RoleResponse]:
    """Get a single role by ID within organization scope."""
    svc = RBACService(session)
    try:
        role = await svc.get_role(role_id, tenant.organization_id)
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return APIResponse(
        success=True,
        data=RoleResponse.model_validate(role),
        meta=_meta(x_request_id),
    )


@router.patch(
    "/roles/{role_id}",
    response_model=APIResponse[RoleResponse],
    summary="Update Custom Role",
)
async def update_role(
    role_id: UUID,
    payload: RoleUpdateRequest,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[RoleResponse]:
    """Update a custom role's name or description."""
    svc = RBACService(session)
    try:
        role = await svc.update_role(
            role_id=role_id,
            organization_id=tenant.organization_id,
            name=payload.name,
            description=payload.description,
        )
        await session.commit()
        await session.refresh(role)
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SystemRoleProtectedError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return APIResponse(
        success=True,
        data=RoleResponse.model_validate(role),
        meta=_meta(x_request_id),
    )


@router.delete(
    "/roles/{role_id}",
    response_model=APIResponse[dict[str, str]],
    summary="Delete Custom Role",
)
async def delete_role(
    role_id: UUID,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    """Delete a custom role."""
    svc = RBACService(session)
    try:
        await svc.delete_role(role_id=role_id, organization_id=tenant.organization_id)
        await session.commit()
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SystemRoleProtectedError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    return APIResponse(
        success=True,
        data={"message": "Role deleted."},
        meta=_meta(x_request_id),
    )


@router.get(
    "/roles/{role_id}/permissions",
    response_model=APIResponse[list[str]],
    summary="Get Role Permissions",
)
async def get_role_permissions(
    role_id: UUID,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[str]]:
    """Get assigned permission names for a role."""
    svc = RBACService(session)
    try:
        perms = await svc.get_role_permissions(
            role_id=role_id,
            organization_id=tenant.organization_id,
        )
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return APIResponse(success=True, data=perms, meta=_meta(x_request_id))


@router.put(
    "/roles/{role_id}/permissions",
    response_model=APIResponse[list[str]],
    summary="Replace Role Permissions",
)
async def put_role_permissions(
    role_id: UUID,
    payload: RolePermissionsUpdateRequest,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[str]]:
    """Replace permissions assigned to a custom role."""
    svc = RBACService(session)
    try:
        perms = await svc.set_role_permissions(
            role_id=role_id,
            organization_id=tenant.organization_id,
            permission_names=payload.permissions,
        )
        await session.commit()
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SystemRoleProtectedError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
    except InvalidScopeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc

    return APIResponse(success=True, data=perms, meta=_meta(x_request_id))


@router.post(
    "/users/{user_id}/roles",
    response_model=APIResponse[UserRoleAssignmentResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Assign Role to User",
)
async def assign_role_to_user(
    user_id: UUID,
    payload: UserRoleAssignRequest,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[UserRoleAssignmentResponse]:
    """Assign a custom role to a user within organization/restaurant/branch scope."""
    svc = RBACService(session)
    try:
        assignment = await svc.assign_user_role(
            user_id=user_id,
            role_id=payload.role_id,
            organization_id=tenant.organization_id,
            restaurant_id=payload.restaurant_id,
            branch_id=payload.branch_id,
        )
        await session.commit()
        await session.refresh(assignment)
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except InvalidScopeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc

    return APIResponse(
        success=True,
        data=UserRoleAssignmentResponse.model_validate(assignment),
        meta=_meta(x_request_id),
    )


@router.delete(
    "/users/{user_id}/roles/{assignment_id}",
    response_model=APIResponse[dict[str, str]],
    summary="Remove User Role Assignment",
)
async def remove_user_role(
    user_id: UUID,
    assignment_id: UUID,
    tenant: Annotated[
        TenantContext, Depends(require_permission(Permission.ORGANIZATION_MANAGE_MEMBERS))
    ],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    """Remove a user's custom role assignment."""
    svc = RBACService(session)
    try:
        await svc.remove_user_role(
            user_id=user_id,
            assignment_id=assignment_id,
            organization_id=tenant.organization_id,
        )
        await session.commit()
    except RoleNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return APIResponse(
        success=True,
        data={"message": "Role assignment removed."},
        meta=_meta(x_request_id),
    )
