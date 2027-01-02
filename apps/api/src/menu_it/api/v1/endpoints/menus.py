"""Phase 05 Menu Management FastAPI endpoints (P05-01 through P05-15)."""

import contextlib
from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.api.dependencies.tenant import TenantContext, get_tenant_context_from_request
from menu_it.authorization.permissions import Permission
from menu_it.authorization.policies import ORGANIZATION_ROLE_PERMISSIONS
from menu_it.database.models.menu import (
    MenuVersion,
)
from menu_it.database.session import get_db_session
from menu_it.domain.menu_management.rules import MenuDomainError
from menu_it.schemas.common import APIResponse, ResponseMetadata
from menu_it.services.menu_management import (
    MenuConflictError,
    MenuManagementService,
    MenuNotFoundError,
)
from menu_it.services.publishing import invalidate_restaurant_storefront

router = APIRouter(tags=["Menu Management (Phase 05)"])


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


def _handle_menu_error(exc: Exception) -> None:
    if isinstance(exc, MenuNotFoundError):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    if isinstance(exc, MenuConflictError):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if isinstance(exc, MenuDomainError):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(exc)
        ) from exc
    raise exc


class MenuCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    slug: str = Field(min_length=1, max_length=180)
    description: str | None = None
    menu_type: str = "GENERAL"
    is_default: bool = False
    display_order: int = Field(default=0, ge=0)
    timezone: str = "UTC"


class MenuUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    slug: str | None = Field(default=None, min_length=1, max_length=180)
    description: str | None = None
    menu_type: str | None = None
    is_default: bool | None = None
    display_order: int | None = Field(default=None, ge=0)
    timezone: str | None = None


class MenuResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    organization_id: UUID
    restaurant_id: UUID
    name: str
    slug: str
    description: str | None = None
    menu_type: str
    status: str
    is_default: bool
    display_order: int
    timezone: str
    published_version_id: UUID | None = None
    version: int
    created_at: datetime
    updated_at: datetime


class CategoryCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = None
    parent_category_id: UUID | None = None
    display_order: int = Field(default=0, ge=0)
    is_visible: bool = True


class CategoryUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    parent_category_id: UUID | None = None
    display_order: int | None = Field(default=None, ge=0)
    is_visible: bool | None = None


class DisplayOrderEntry(BaseModel):
    id: UUID
    display_order: int = Field(ge=0)


class ReorderRequest(BaseModel):
    items: list[DisplayOrderEntry]


class CategoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    menu_id: UUID
    parent_category_id: UUID | None = None
    name: str
    description: str | None = None
    display_order: int
    is_visible: bool
    status: str


class ProductCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    slug: str = Field(min_length=1, max_length=200)
    short_description: str | None = Field(default=None, max_length=300)
    description: str | None = None
    sku: str | None = Field(default=None, max_length=100)
    base_price_minor: int = Field(ge=0)
    currency_code: str = Field(default="INR", min_length=3, max_length=3)
    price_display_mode: str = "tax_exclusive"
    tax_rate_bps: int = Field(default=0, ge=0)
    is_featured: bool = False
    display_order: int = Field(default=0, ge=0)


class ProductUpdateRequest(BaseModel):
    category_id: UUID | None = None
    name: str | None = Field(default=None, min_length=1, max_length=180)
    slug: str | None = Field(default=None, min_length=1, max_length=200)
    short_description: str | None = Field(default=None, max_length=300)
    description: str | None = None
    sku: str | None = Field(default=None, max_length=100)
    base_price_minor: int | None = Field(default=None, ge=0)
    currency_code: str | None = Field(default=None, min_length=3, max_length=3)
    price_display_mode: str | None = None
    tax_rate_bps: int | None = Field(default=None, ge=0)
    is_featured: bool | None = None
    display_order: int | None = Field(default=None, ge=0)
    status: str | None = None


class ProductDuplicateRequest(BaseModel):
    target_category_id: UUID | None = None
    name: str | None = Field(default=None, min_length=1, max_length=180)
    slug: str | None = Field(default=None, min_length=1, max_length=200)


class ProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    category_id: UUID
    name: str
    slug: str
    short_description: str | None = None
    description: str | None = None
    sku: str | None = None
    base_price_minor: int
    currency_code: str
    price_display_mode: str
    tax_rate_bps: int
    is_featured: bool
    display_order: int
    status: str
    manual_availability: str
    stock_mode: str
    stock_quantity: int | None = None
    dietary_attributes: list[str]
    allergens: list[dict[str, str]]
    ingredient_description: str | None = None
    image_url: str | None = None
    thumbnail_url: str | None = None
    alt_text: str | None = None
    media: list[dict[str, Any]] = Field(default_factory=list)
    version: int


class ProductMediaAttachRequest(BaseModel):
    media_asset_id: UUID
    media_role: str = "primary"
    alt_text: str | None = Field(default=None, max_length=250)
    display_order: int = Field(default=0, ge=0)


async def _serialize_products(
    svc: MenuManagementService,
    organization_id: UUID,
    prods: list[Any],
) -> list[ProductResponse]:
    media_map = await svc.get_products_media_map(organization_id, [p.id for p in prods])
    serialized: list[ProductResponse] = []
    for p in prods:
        items = media_map.get(p.id, [])
        primary = next(
            (m for m in items if m.get("media_role") == "primary"), items[0] if items else None
        )
        dto = ProductResponse.model_validate(p)
        dto.media = items
        dto.image_url = primary["image_url"] if primary else None
        dto.thumbnail_url = primary["thumbnail_url"] if primary else None
        dto.alt_text = primary["alt_text"] if primary else None
        serialized.append(dto)
    return serialized


async def _serialize_product(
    svc: MenuManagementService,
    organization_id: UUID,
    prod: Any,
) -> ProductResponse:
    return (await _serialize_products(svc, organization_id, [prod]))[0]


class AvailabilityUpdateRequest(BaseModel):
    manual_availability: str
    stock_mode: str | None = None
    stock_quantity: int | None = None


class DietaryUpdateRequest(BaseModel):
    dietary_attributes: list[str]
    allergens: list[dict[str, str]] = []
    ingredient_description: str | None = None


class VariantGroupCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    selection_type: str = "single"
    is_required: bool = True
    min_selections: int = Field(default=1, ge=0)
    max_selections: int = Field(default=1, ge=0)


class VariantOptionCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    price_adjustment_minor: int = Field(default=0, ge=0)
    explicit_price_minor: int | None = Field(default=None, ge=0)


class AddonGroupCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    selection_type: str = "multiple"
    is_required: bool = False
    min_selections: int = Field(default=0, ge=0)
    max_selections: int = Field(default=4, ge=0)


class AddonOptionCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    price_adjustment_minor: int = Field(default=0, ge=0)


class MenuDuplicateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=150)
    slug: str = Field(min_length=1, max_length=180)


class MenuRollbackRequest(BaseModel):
    version_id: UUID


class CsvImportRequest(BaseModel):
    csv_text: str


@router.get("/restaurants/{restaurant_id}/menus", response_model=APIResponse[list[MenuResponse]])
async def list_menus(
    restaurant_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[MenuResponse]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        menus = await svc.list_menus(tenant.organization_id, restaurant_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data=[MenuResponse.model_validate(m) for m in menus],
        meta=_meta(x_request_id),
    )


@router.post(
    "/restaurants/{restaurant_id}/menus",
    response_model=APIResponse[MenuResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_menu(
    restaurant_id: UUID,
    payload: MenuCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuResponse]:
    _require_perm(tenant, Permission.MENU_CREATE)
    svc = MenuManagementService(session)
    try:
        menu = await svc.create_menu(
            organization_id=tenant.organization_id,
            restaurant_id=restaurant_id,
            **payload.model_dump(),
        )
        await session.commit()
        await session.refresh(menu)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=MenuResponse.model_validate(menu), meta=_meta(x_request_id)
    )


@router.post("/menus/{menu_id}/activate", response_model=APIResponse[MenuResponse])
async def activate_menu(
    menu_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        menu = await svc.transition_menu_status(
            organization_id=tenant.organization_id, menu_id=menu_id, status_value="ACTIVE"
        )
        await session.commit()
        await session.refresh(menu)
        await invalidate_restaurant_storefront(
            session,
            getattr(request.app.state, "cache", None),
            tenant.organization_id,
            menu.restaurant_id,
        )
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=MenuResponse.model_validate(menu), meta=_meta(x_request_id)
    )


@router.get("/menus/{menu_id}", response_model=APIResponse[MenuResponse])
async def get_menu(
    menu_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuResponse]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        menu = await svc.get_menu(tenant.organization_id, menu_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=MenuResponse.model_validate(menu), meta=_meta(x_request_id)
    )


@router.patch("/menus/{menu_id}", response_model=APIResponse[MenuResponse])
async def update_menu(
    menu_id: UUID,
    payload: MenuUpdateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        menu = await svc.update_menu(
            organization_id=tenant.organization_id,
            menu_id=menu_id,
            updates=payload.model_dump(exclude_unset=True),
        )
        await session.commit()
        await session.refresh(menu)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=MenuResponse.model_validate(menu), meta=_meta(x_request_id)
    )


@router.delete("/menus/{menu_id}", response_model=APIResponse[dict[str, str]])
async def delete_menu(
    menu_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        menu = await svc.get_menu(tenant.organization_id, menu_id)
        rest_id = menu.restaurant_id
        was_published = menu.published_version_id is not None
        await svc.delete_menu(organization_id=tenant.organization_id, menu_id=menu_id)
        await session.commit()
        if was_published:
            await invalidate_restaurant_storefront(
                session,
                getattr(request.app.state, "cache", None),
                tenant.organization_id,
                rest_id,
            )
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data={"deleted_id": str(menu_id)}, meta=_meta(x_request_id))


@router.post("/menus/{menu_id}/archive", response_model=APIResponse[MenuResponse])
async def archive_menu(
    menu_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        menu = await svc.transition_menu_status(
            organization_id=tenant.organization_id, menu_id=menu_id, status_value="ARCHIVED"
        )
        await session.commit()
        await session.refresh(menu)
        await invalidate_restaurant_storefront(
            session,
            getattr(request.app.state, "cache", None),
            tenant.organization_id,
            menu.restaurant_id,
        )
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=MenuResponse.model_validate(menu), meta=_meta(x_request_id)
    )


@router.get("/menus/{menu_id}/categories", response_model=APIResponse[list[CategoryResponse]])
async def list_categories(
    menu_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[CategoryResponse]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        cats = await svc.list_categories(tenant.organization_id, menu_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data=[CategoryResponse.model_validate(c) for c in cats],
        meta=_meta(x_request_id),
    )


@router.post(
    "/menus/{menu_id}/categories",
    response_model=APIResponse[CategoryResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_category(
    menu_id: UUID,
    payload: CategoryCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[CategoryResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        cat = await svc.create_category(
            organization_id=tenant.organization_id, menu_id=menu_id, **payload.model_dump()
        )
        await session.commit()
        await session.refresh(cat)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=CategoryResponse.model_validate(cat), meta=_meta(x_request_id)
    )


@router.patch("/categories/{category_id}", response_model=APIResponse[CategoryResponse])
async def update_category(
    category_id: UUID,
    payload: CategoryUpdateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[CategoryResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        cat = await svc.update_category(
            organization_id=tenant.organization_id,
            category_id=category_id,
            updates=payload.model_dump(exclude_unset=True),
        )
        await session.commit()
        await session.refresh(cat)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=CategoryResponse.model_validate(cat), meta=_meta(x_request_id)
    )


@router.delete("/categories/{category_id}", response_model=APIResponse[dict[str, str]])
async def delete_category(
    category_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        await svc.delete_category(organization_id=tenant.organization_id, category_id=category_id)
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data={"deleted_id": str(category_id)}, meta=_meta(x_request_id)
    )


@router.post(
    "/menus/{menu_id}/categories/reorder", response_model=APIResponse[list[CategoryResponse]]
)
async def reorder_categories(
    menu_id: UUID,
    payload: ReorderRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[CategoryResponse]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        cats = await svc.reorder_categories(
            organization_id=tenant.organization_id,
            menu_id=menu_id,
            items=[item.model_dump() for item in payload.items],
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data=[CategoryResponse.model_validate(c) for c in cats],
        meta=_meta(x_request_id),
    )


@router.get("/categories/{category_id}/products", response_model=APIResponse[list[ProductResponse]])
async def list_products(
    category_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[ProductResponse]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        prods = await svc.list_products(tenant.organization_id, category_id)
        data = await _serialize_products(svc, tenant.organization_id, prods)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data=data,
        meta=_meta(x_request_id),
    )


@router.post(
    "/categories/{category_id}/products",
    response_model=APIResponse[ProductResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_product(
    category_id: UUID,
    payload: ProductCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ProductResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        prod = await svc.create_product(
            organization_id=tenant.organization_id, category_id=category_id, **payload.model_dump()
        )
        await session.commit()
        await session.refresh(prod)
        data = await _serialize_product(svc, tenant.organization_id, prod)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))


@router.get("/products/{product_id}", response_model=APIResponse[ProductResponse])
async def get_product(
    product_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ProductResponse]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        prod = await svc.get_product(tenant.organization_id, product_id)
        data = await _serialize_product(svc, tenant.organization_id, prod)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))


@router.patch("/products/{product_id}", response_model=APIResponse[ProductResponse])
async def update_product(
    product_id: UUID,
    payload: ProductUpdateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ProductResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        prod = await svc.update_product(
            organization_id=tenant.organization_id,
            product_id=product_id,
            updates=payload.model_dump(exclude_unset=True),
        )
        await session.commit()
        await invalidate_restaurant_storefront(
            session,
            getattr(request.app.state, "cache", None),
            tenant.organization_id,
            prod.restaurant_id,
        )
        await session.refresh(prod)
        data = await _serialize_product(svc, tenant.organization_id, prod)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))


@router.delete("/products/{product_id}", response_model=APIResponse[dict[str, str]])
async def delete_product(
    product_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        await svc.delete_product(organization_id=tenant.organization_id, product_id=product_id)
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data={"deleted_id": str(product_id)}, meta=_meta(x_request_id))


@router.post(
    "/products/{product_id}/duplicate",
    response_model=APIResponse[ProductResponse],
    status_code=status.HTTP_201_CREATED,
)
async def duplicate_product(
    product_id: UUID,
    payload: ProductDuplicateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ProductResponse]:
    _require_perm(tenant, Permission.MENU_CREATE)
    svc = MenuManagementService(session)
    try:
        cloned = await svc.duplicate_product(
            organization_id=tenant.organization_id,
            product_id=product_id,
            target_category_id=payload.target_category_id,
            new_name=payload.name,
            new_slug=payload.slug,
        )
        await session.commit()
        await session.refresh(cloned)
        data = await _serialize_product(svc, tenant.organization_id, cloned)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))


@router.post(
    "/categories/{category_id}/products/reorder", response_model=APIResponse[list[ProductResponse]]
)
async def reorder_products(
    category_id: UUID,
    payload: ReorderRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[ProductResponse]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        prods = await svc.reorder_products(
            organization_id=tenant.organization_id,
            category_id=category_id,
            items=[item.model_dump() for item in payload.items],
        )
        await session.commit()
        data = await _serialize_products(svc, tenant.organization_id, prods)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data=data,
        meta=_meta(x_request_id),
    )


@router.patch("/products/{product_id}/availability", response_model=APIResponse[ProductResponse])
async def update_product_availability(
    product_id: UUID,
    payload: AvailabilityUpdateRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ProductResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        prod = await svc.set_product_availability(
            organization_id=tenant.organization_id,
            product_id=product_id,
            manual_availability=payload.manual_availability,
            stock_mode=payload.stock_mode,
            stock_quantity=payload.stock_quantity,
        )
        await session.commit()
        await invalidate_restaurant_storefront(
            session,
            getattr(request.app.state, "cache", None),
            tenant.organization_id,
            prod.restaurant_id,
        )
        await session.refresh(prod)
        data = await _serialize_product(svc, tenant.organization_id, prod)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))


@router.put("/products/{product_id}/dietary", response_model=APIResponse[ProductResponse])
async def update_product_dietary(
    product_id: UUID,
    payload: DietaryUpdateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[ProductResponse]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        prod = await svc.update_product(
            organization_id=tenant.organization_id,
            product_id=product_id,
            updates=payload.model_dump(),
        )
        await session.commit()
        await session.refresh(prod)
        data = await _serialize_product(svc, tenant.organization_id, prod)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))


@router.post("/products/{product_id}/variant-groups", response_model=APIResponse[dict[str, Any]])
async def create_variant_group(
    product_id: UUID,
    payload: VariantGroupCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        grp = await svc.add_variant_group(
            organization_id=tenant.organization_id, product_id=product_id, **payload.model_dump()
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={"id": str(grp.id), "name": grp.name, "selection_type": grp.selection_type},
        meta=_meta(x_request_id),
    )


@router.post("/variant-groups/{group_id}/options", response_model=APIResponse[dict[str, Any]])
async def create_variant_option(
    group_id: UUID,
    payload: VariantOptionCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        opt = await svc.add_variant_option(
            organization_id=tenant.organization_id, group_id=group_id, **payload.model_dump()
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={"id": str(opt.id), "name": opt.name},
        meta=_meta(x_request_id),
    )


@router.get(
    "/products/{product_id}/variant-groups", response_model=APIResponse[list[dict[str, Any]]]
)
async def list_variant_groups(
    product_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, Any]]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        groups = await svc.list_variant_groups(tenant.organization_id, product_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=groups, meta=_meta(x_request_id))


@router.delete("/variant-groups/{group_id}", response_model=APIResponse[dict[str, str]])
async def delete_variant_group(
    group_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        await svc.delete_variant_group(organization_id=tenant.organization_id, group_id=group_id)
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data={"deleted_id": str(group_id)}, meta=_meta(x_request_id))


@router.get("/products/{product_id}/addon-groups", response_model=APIResponse[list[dict[str, Any]]])
async def list_addon_groups(
    product_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, Any]]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        groups = await svc.list_addon_groups(tenant.organization_id, product_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=groups, meta=_meta(x_request_id))


@router.post("/products/{product_id}/addon-groups", response_model=APIResponse[dict[str, Any]])
async def create_addon_group(
    product_id: UUID,
    payload: AddonGroupCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        grp = await svc.add_addon_group(
            organization_id=tenant.organization_id, product_id=product_id, **payload.model_dump()
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={"id": str(grp.id), "name": grp.name, "selection_type": grp.selection_type},
        meta=_meta(x_request_id),
    )


@router.post("/addon-groups/{group_id}/options", response_model=APIResponse[dict[str, Any]])
async def create_addon_option(
    group_id: UUID,
    payload: AddonOptionCreateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        opt = await svc.add_addon_option(
            organization_id=tenant.organization_id, group_id=group_id, **payload.model_dump()
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={"id": str(opt.id), "name": opt.name},
        meta=_meta(x_request_id),
    )


@router.delete("/addon-groups/{group_id}", response_model=APIResponse[dict[str, str]])
async def delete_addon_group(
    group_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        await svc.delete_addon_group(organization_id=tenant.organization_id, group_id=group_id)
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data={"deleted_id": str(group_id)}, meta=_meta(x_request_id))


@router.get("/products/{product_id}/media", response_model=APIResponse[list[dict[str, Any]]])
async def list_product_media(
    product_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, Any]]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        items = await svc.list_product_media(tenant.organization_id, product_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=items, meta=_meta(x_request_id))


@router.post(
    "/products/{product_id}/media",
    response_model=APIResponse[dict[str, Any]],
    status_code=status.HTTP_201_CREATED,
)
async def attach_product_media(
    product_id: UUID,
    payload: ProductMediaAttachRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        media = await svc.attach_product_media(
            organization_id=tenant.organization_id,
            product_id=product_id,
            media_asset_id=payload.media_asset_id,
            media_role=payload.media_role,
            alt_text=payload.alt_text,
            display_order=payload.display_order,
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=media, meta=_meta(x_request_id))


@router.delete(
    "/products/{product_id}/media/{media_id}", response_model=APIResponse[dict[str, str]]
)
async def delete_product_media(
    product_id: UUID,
    media_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, str]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        await svc.delete_product_media(
            organization_id=tenant.organization_id,
            product_id=product_id,
            media_id=media_id,
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data={"deleted_id": str(media_id)}, meta=_meta(x_request_id))


@router.post("/menus/{menu_id}/duplicate", response_model=APIResponse[MenuResponse])
async def duplicate_menu(
    menu_id: UUID,
    payload: MenuDuplicateRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[MenuResponse]:
    _require_perm(tenant, Permission.MENU_CREATE)
    svc = MenuManagementService(session)
    try:
        cloned = await svc.duplicate_menu(
            organization_id=tenant.organization_id,
            source_menu_id=menu_id,
            new_name=payload.name,
            new_slug=payload.slug,
        )
        await session.commit()
        await session.refresh(cloned)
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True, data=MenuResponse.model_validate(cloned), meta=_meta(x_request_id)
    )


@router.post("/menus/{menu_id}/publish", response_model=APIResponse[dict[str, Any]])
async def publish_menu(
    menu_id: UUID,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_PUBLISH)
    svc = MenuManagementService(session)
    try:
        version = await svc.publish_menu(
            organization_id=tenant.organization_id, menu_id=menu_id, actor_user_id=tenant.user_id
        )
        await session.commit()
        await invalidate_restaurant_storefront(
            session,
            getattr(request.app.state, "cache", None),
            tenant.organization_id,
            version.restaurant_id,
        )
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={
            "version_id": str(version.id),
            "version_number": version.version_number,
            "content_hash": version.content_hash,
            "status": version.status,
        },
        meta=_meta(x_request_id),
    )


@router.post("/menus/{menu_id}/rollback", response_model=APIResponse[dict[str, Any]])
async def rollback_menu(
    menu_id: UUID,
    payload: MenuRollbackRequest,
    request: Request,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_PUBLISH)
    svc = MenuManagementService(session)
    try:
        version = await svc.rollback_menu(
            organization_id=tenant.organization_id,
            menu_id=menu_id,
            target_version_id=payload.version_id,
            actor_user_id=tenant.user_id,
        )
        await session.commit()
        await invalidate_restaurant_storefront(
            session,
            getattr(request.app.state, "cache", None),
            tenant.organization_id,
            version.restaurant_id,
        )
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={"version_id": str(version.id), "version_number": version.version_number},
        meta=_meta(x_request_id),
    )


@router.get("/menus/{menu_id}/versions", response_model=APIResponse[list[dict[str, Any]]])
async def list_menu_versions(
    menu_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, Any]]]:
    _require_perm(tenant, Permission.MENU_READ)
    res = await session.execute(
        select(MenuVersion)
        .where(
            MenuVersion.organization_id == tenant.organization_id, MenuVersion.menu_id == menu_id
        )
        .order_by(desc(MenuVersion.version_number))
    )
    versions = [
        {
            "id": str(v.id),
            "version_number": v.version_number,
            "status": v.status,
            "content_hash": v.content_hash,
            "published_at": v.published_at.isoformat() if v.published_at else None,
        }
        for v in res.scalars().all()
    ]
    return APIResponse(success=True, data=versions, meta=_meta(x_request_id))


@router.post("/menus/{menu_id}/preview", response_model=APIResponse[dict[str, Any]])
async def preview_menu_draft(
    menu_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        snapshot = await svc.build_menu_snapshot(tenant.organization_id, menu_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=snapshot, meta=_meta(x_request_id))


@router.post("/menus/{menu_id}/imports", response_model=APIResponse[dict[str, Any]])
async def import_menu_csv(
    menu_id: UUID,
    payload: CsvImportRequest,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[dict[str, Any]]:
    _require_perm(tenant, Permission.MENU_UPDATE)
    svc = MenuManagementService(session)
    try:
        job = await svc.create_csv_import_job(
            organization_id=tenant.organization_id, menu_id=menu_id, csv_text=payload.csv_text
        )
        await session.commit()
    except Exception as exc:
        await session.rollback()
        _handle_menu_error(exc)
        raise
    return APIResponse(
        success=True,
        data={
            "job_id": str(job.id),
            "status": job.status,
            "total_rows": job.total_rows,
            "valid_rows": job.valid_rows_count,
            "invalid_rows": job.invalid_rows_count,
            "errors": job.parsed_payload.get("errors", []),
        },
        meta=_meta(x_request_id),
    )


@router.get("/menus/{menu_id}/exports")
async def export_menu_csv(
    menu_id: UUID,
    tenant: Annotated[TenantContext, Depends(get_tenant_context_from_request)],
    session: Annotated[AsyncSession, Depends(get_db_session)],
) -> Response:
    _require_perm(tenant, Permission.MENU_READ)
    svc = MenuManagementService(session)
    try:
        csv_data = await svc.export_menu_csv(tenant.organization_id, menu_id)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="menu-{menu_id}.csv"'},
    )


@router.get(
    "/public/restaurants/{restaurant_slug}/menus",
    response_model=APIResponse[list[dict[str, Any]]],
)
async def get_public_menus(
    restaurant_slug: str,
    session: Annotated[AsyncSession, Depends(get_db_session)],
    x_request_id: Annotated[str | None, Header(alias="X-Request-ID")] = None,
) -> APIResponse[list[dict[str, Any]]]:
    svc = MenuManagementService(session)
    try:
        data = await svc.get_public_menus_by_restaurant_slug(restaurant_slug)
    except Exception as exc:
        _handle_menu_error(exc)
        raise
    return APIResponse(success=True, data=data, meta=_meta(x_request_id))
