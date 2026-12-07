"""Phase 05 Menu Management application service (P05-01 through P05-15)."""

import copy
import csv
import hashlib
import io
import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.file import FileModel
from menu_it.database.models.menu import (
    Menu,
    MenuCategory,
    MenuImportJob,
    MenuProduct,
    MenuProductMedia,
    MenuScheduleException,
    MenuSchedulePeriod,
    MenuVersion,
    ProductAddonGroup,
    ProductAddonOption,
    ProductVariantGroup,
    ProductVariantOption,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.domain.menu_management.rules import (
    MenuDomainError,
    detect_category_cycle,
    parse_menu_csv,
    resolve_product_availability,
    sanitize_csv_cell,
)
from menu_it.platform.files.urls import public_file_content_url


class MenuNotFoundError(Exception):
    """Raised when a menu, category, or product is not found in tenant scope."""


class MenuConflictError(Exception):
    """Raised on duplicate slugs or optimistic version conflicts."""


class MenuManagementService:
    """Tenant-scoped service for menus, categories, products, variants, add-ons, and publishing."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _require_restaurant(self, organization_id: UUID, restaurant_id: UUID) -> Restaurant:
        res = await self.session.execute(
            select(Restaurant).where(
                Restaurant.id == restaurant_id,
                Restaurant.organization_id == organization_id,
            )
        )
        rest = res.scalar_one_or_none()
        if not rest:
            raise MenuNotFoundError("Restaurant not found in organization.")
        return rest

    async def _get_menu(self, organization_id: UUID, menu_id: UUID) -> Menu:
        res = await self.session.execute(
            select(Menu).where(Menu.id == menu_id, Menu.organization_id == organization_id)
        )
        menu = res.scalar_one_or_none()
        if not menu:
            raise MenuNotFoundError("Menu not found.")
        return menu

    async def _get_category(self, organization_id: UUID, category_id: UUID) -> MenuCategory:
        res = await self.session.execute(
            select(MenuCategory).where(
                MenuCategory.id == category_id,
                MenuCategory.organization_id == organization_id,
            )
        )
        cat = res.scalar_one_or_none()
        if not cat:
            raise MenuNotFoundError("Category not found.")
        return cat

    async def _get_product(self, organization_id: UUID, product_id: UUID) -> MenuProduct:
        res = await self.session.execute(
            select(MenuProduct).where(
                MenuProduct.id == product_id,
                MenuProduct.organization_id == organization_id,
            )
        )
        prod = res.scalar_one_or_none()
        if not prod:
            raise MenuNotFoundError("Product not found.")
        return prod

    @staticmethod
    def _apply_display_order(
        by_id: dict[UUID, Any], items: list[dict[str, Any]], entity_label: str
    ) -> None:
        for entry in items:
            item_id = UUID(str(entry["id"]))
            if item_id not in by_id:
                raise MenuDomainError(f"{entity_label} '{item_id}' does not belong to this scope.")
            by_id[item_id].display_order = int(entry["display_order"])

    async def _delete_products_by_ids(self, product_ids: list[UUID]) -> None:
        if not product_ids:
            return
        vg_ids = select(ProductVariantGroup.id).where(
            ProductVariantGroup.product_id.in_(product_ids)
        )
        ag_ids = select(ProductAddonGroup.id).where(ProductAddonGroup.product_id.in_(product_ids))
        await self.session.execute(
            delete(ProductVariantOption).where(ProductVariantOption.variant_group_id.in_(vg_ids))
        )
        await self.session.execute(
            delete(ProductVariantGroup).where(ProductVariantGroup.product_id.in_(product_ids))
        )
        await self.session.execute(
            delete(ProductAddonOption).where(ProductAddonOption.addon_group_id.in_(ag_ids))
        )
        await self.session.execute(
            delete(ProductAddonGroup).where(ProductAddonGroup.product_id.in_(product_ids))
        )
        await self.session.execute(
            delete(MenuProductMedia).where(MenuProductMedia.product_id.in_(product_ids))
        )
        await self.session.execute(delete(MenuProduct).where(MenuProduct.id.in_(product_ids)))

    async def _list_option_groups(
        self,
        organization_id: UUID,
        product_id: UUID,
        *,
        group_model: Any,
        option_model: Any,
        fk_attr: str,
    ) -> list[dict[str, Any]]:
        await self._get_product(organization_id, product_id)
        grp_res = await self.session.execute(
            select(group_model)
            .where(
                group_model.organization_id == organization_id, group_model.product_id == product_id
            )
            .order_by(group_model.display_order.asc(), group_model.created_at.asc())
        )
        groups = list(grp_res.scalars().all())
        if not groups:
            return []
        group_ids = [g.id for g in groups]
        fk_col = getattr(option_model, fk_attr)
        opt_res = await self.session.execute(
            select(option_model)
            .where(option_model.organization_id == organization_id, fk_col.in_(group_ids))
            .order_by(option_model.display_order.asc(), option_model.created_at.asc())
        )
        options_by_group: dict[UUID, list[Any]] = {gid: [] for gid in group_ids}
        for opt in opt_res.scalars().all():
            options_by_group[getattr(opt, fk_attr)].append(opt)
        return [
            {
                "id": str(grp.id),
                "product_id": str(grp.product_id),
                "name": grp.name,
                "selection_type": grp.selection_type,
                "is_required": grp.is_required,
                "min_selections": grp.min_selections,
                "max_selections": grp.max_selections,
                "display_order": grp.display_order,
                "options": [
                    {
                        "id": str(opt.id),
                        "name": opt.name,
                        "price_adjustment_minor": opt.price_adjustment_minor,
                        **(
                            {"explicit_price_minor": opt.explicit_price_minor}
                            if hasattr(opt, "explicit_price_minor")
                            else {}
                        ),
                        "is_available": opt.is_available,
                        "display_order": opt.display_order,
                    }
                    for opt in options_by_group.get(grp.id, [])
                ],
            }
            for grp in groups
        ]

    # ------------------------------------------------------------------
    # Menus (P05-01)
    # ------------------------------------------------------------------
    async def get_menu(self, organization_id: UUID, menu_id: UUID) -> Menu:
        return await self._get_menu(organization_id, menu_id)

    async def list_menus(self, organization_id: UUID, restaurant_id: UUID) -> list[Menu]:
        await self._require_restaurant(organization_id, restaurant_id)
        res = await self.session.execute(
            select(Menu)
            .where(Menu.organization_id == organization_id, Menu.restaurant_id == restaurant_id)
            .order_by(Menu.display_order.asc(), Menu.created_at.asc())
        )
        return list(res.scalars().all())

    async def create_menu(
        self,
        *,
        organization_id: UUID,
        restaurant_id: UUID,
        name: str,
        slug: str,
        description: str | None = None,
        menu_type: str = "GENERAL",
        is_default: bool = False,
        display_order: int = 0,
        timezone: str = "UTC",
    ) -> Menu:
        await self._require_restaurant(organization_id, restaurant_id)
        clean_slug = slug.strip().lower()
        existing = await self.session.execute(
            select(Menu).where(Menu.restaurant_id == restaurant_id, Menu.slug == clean_slug)
        )
        if existing.scalar_one_or_none():
            raise MenuConflictError(f"Menu slug '{clean_slug}' already exists in this restaurant.")

        menu = Menu(
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            name=name.strip(),
            slug=clean_slug,
            description=description.strip() if description else None,
            menu_type=menu_type.strip().upper(),
            status="DRAFT",
            is_default=is_default,
            display_order=display_order,
            timezone=timezone,
        )
        self.session.add(menu)
        await self.session.flush()
        return menu

    async def update_menu(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        updates: dict[str, Any],
    ) -> Menu:
        menu = await self._get_menu(organization_id, menu_id)
        if "name" in updates:
            clean_name = (updates["name"] or "").strip()
            if not clean_name:
                raise MenuDomainError("Menu name cannot be empty.")
            menu.name = clean_name
        if "slug" in updates and updates["slug"] is not None:
            clean_slug = updates["slug"].strip().lower()
            if not clean_slug:
                raise MenuDomainError("Menu slug cannot be empty.")
            if clean_slug != menu.slug:
                existing = await self.session.execute(
                    select(Menu).where(
                        Menu.restaurant_id == menu.restaurant_id,
                        Menu.slug == clean_slug,
                        Menu.id != menu.id,
                    )
                )
                if existing.scalar_one_or_none():
                    raise MenuConflictError(
                        f"Menu slug '{clean_slug}' already exists in this restaurant."
                    )
                menu.slug = clean_slug
        if "description" in updates:
            raw_desc = updates["description"]
            menu.description = (
                raw_desc.strip() if isinstance(raw_desc, str) and raw_desc.strip() else None
            )
        if "menu_type" in updates and updates["menu_type"] is not None:
            menu.menu_type = str(updates["menu_type"]).strip().upper()
        for key in ("is_default", "display_order", "timezone"):
            if key in updates and updates[key] is not None:
                setattr(menu, key, updates[key])
        menu.version += 1
        await self.session.flush()
        return menu

    async def delete_menu(self, *, organization_id: UUID, menu_id: UUID) -> None:
        menu = await self._get_menu(organization_id, menu_id)
        cat_res = await self.session.execute(
            select(MenuCategory.id).where(MenuCategory.menu_id == menu.id)
        )
        cat_ids = list(cat_res.scalars().all())
        if cat_ids:
            prod_res = await self.session.execute(
                select(MenuProduct.id).where(MenuProduct.category_id.in_(cat_ids))
            )
            await self._delete_products_by_ids(list(prod_res.scalars().all()))
        await self.session.execute(
            delete(MenuSchedulePeriod).where(MenuSchedulePeriod.menu_id == menu.id)
        )
        await self.session.execute(
            delete(MenuScheduleException).where(MenuScheduleException.menu_id == menu.id)
        )
        await self.session.execute(delete(MenuVersion).where(MenuVersion.menu_id == menu.id))
        await self.session.execute(delete(MenuImportJob).where(MenuImportJob.menu_id == menu.id))
        await self.session.execute(delete(MenuCategory).where(MenuCategory.menu_id == menu.id))
        await self.session.delete(menu)
        await self.session.flush()

    async def transition_menu_status(
        self, *, organization_id: UUID, menu_id: UUID, status_value: str
    ) -> Menu:
        menu = await self._get_menu(organization_id, menu_id)
        menu.status = status_value
        menu.version += 1
        await self.session.flush()
        return menu

    # ------------------------------------------------------------------
    # Categories (P05-02, P05-14)
    # ------------------------------------------------------------------
    async def list_categories(self, organization_id: UUID, menu_id: UUID) -> list[MenuCategory]:
        await self._get_menu(organization_id, menu_id)
        res = await self.session.execute(
            select(MenuCategory)
            .where(
                MenuCategory.organization_id == organization_id,
                MenuCategory.menu_id == menu_id,
            )
            .order_by(MenuCategory.display_order.asc(), MenuCategory.created_at.asc())
        )
        return list(res.scalars().all())

    async def create_category(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        name: str,
        description: str | None = None,
        parent_category_id: UUID | None = None,
        display_order: int = 0,
        is_visible: bool = True,
    ) -> MenuCategory:
        menu = await self._get_menu(organization_id, menu_id)
        if parent_category_id is not None:
            parent = await self._get_category(organization_id, parent_category_id)
            if parent.menu_id != menu.id:
                raise MenuDomainError("Parent category must belong to the same menu.")

        cat = MenuCategory(
            organization_id=organization_id,
            restaurant_id=menu.restaurant_id,
            menu_id=menu.id,
            parent_category_id=parent_category_id,
            name=name.strip(),
            description=description.strip() if description else None,
            display_order=display_order,
            is_visible=is_visible,
        )
        self.session.add(cat)
        await self.session.flush()
        return cat

    async def move_category(
        self,
        *,
        organization_id: UUID,
        category_id: UUID,
        target_parent_id: UUID | None,
    ) -> MenuCategory:
        cat = await self._get_category(organization_id, category_id)
        all_cats = await self.list_categories(organization_id, cat.menu_id)
        parent_map = {c.id: c.parent_category_id for c in all_cats}
        if target_parent_id is not None and target_parent_id not in parent_map:
            raise MenuDomainError("Target parent category must belong to the same menu.")
        detect_category_cycle(cat.id, target_parent_id, parent_map)
        cat.parent_category_id = target_parent_id
        await self.session.flush()
        return cat

    async def update_category(
        self,
        *,
        organization_id: UUID,
        category_id: UUID,
        updates: dict[str, Any],
    ) -> MenuCategory:
        cat = await self._get_category(organization_id, category_id)
        remaining = dict(updates)
        if "parent_category_id" in remaining:
            await self.move_category(
                organization_id=organization_id,
                category_id=category_id,
                target_parent_id=remaining.pop("parent_category_id"),
            )
        if "name" in remaining:
            clean_name = (remaining.pop("name") or "").strip()
            if not clean_name:
                raise MenuDomainError("Category name cannot be empty.")
            cat.name = clean_name
        if "description" in remaining:
            raw_desc = remaining.pop("description")
            cat.description = (
                raw_desc.strip() if isinstance(raw_desc, str) and raw_desc.strip() else None
            )
        for key, value in remaining.items():
            if value is not None and hasattr(cat, key):
                setattr(cat, key, value)
        await self.session.flush()
        return cat

    async def delete_category(self, *, organization_id: UUID, category_id: UUID) -> None:
        cat = await self._get_category(organization_id, category_id)
        child_res = await self.session.execute(
            select(MenuCategory).where(
                MenuCategory.organization_id == organization_id,
                MenuCategory.parent_category_id == cat.id,
            )
        )
        for child in child_res.scalars().all():
            child.parent_category_id = cat.parent_category_id
        prod_res = await self.session.execute(
            select(MenuProduct.id).where(MenuProduct.category_id == cat.id)
        )
        await self._delete_products_by_ids(list(prod_res.scalars().all()))
        await self.session.delete(cat)
        await self.session.flush()

    async def reorder_categories(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        items: list[dict[str, Any]],
    ) -> list[MenuCategory]:
        cats = await self.list_categories(organization_id, menu_id)
        by_id = {c.id: c for c in cats}
        self._apply_display_order(by_id, items, "Category")
        await self.session.flush()
        return sorted(cats, key=lambda c: (c.display_order, c.name))

    # ------------------------------------------------------------------
    # Products, Variants, Add-ons & Availability (P05-03 .. P05-09)
    # ------------------------------------------------------------------
    async def list_products(self, organization_id: UUID, category_id: UUID) -> list[MenuProduct]:
        await self._get_category(organization_id, category_id)
        res = await self.session.execute(
            select(MenuProduct)
            .where(
                MenuProduct.organization_id == organization_id,
                MenuProduct.category_id == category_id,
            )
            .order_by(MenuProduct.display_order.asc(), MenuProduct.created_at.asc())
        )
        return list(res.scalars().all())

    async def create_product(
        self,
        *,
        organization_id: UUID,
        category_id: UUID,
        name: str,
        slug: str,
        base_price_minor: int,
        currency_code: str = "INR",
        short_description: str | None = None,
        description: str | None = None,
        sku: str | None = None,
        price_display_mode: str = "tax_exclusive",
        tax_rate_bps: int = 0,
        is_featured: bool = False,
        display_order: int = 0,
    ) -> MenuProduct:
        if base_price_minor < 0:
            raise MenuDomainError("Base price cannot be negative.")
        cat = await self._get_category(organization_id, category_id)

        prod = MenuProduct(
            organization_id=organization_id,
            restaurant_id=cat.restaurant_id,
            category_id=cat.id,
            name=name.strip(),
            slug=slug.strip().lower(),
            short_description=short_description.strip() if short_description else None,
            description=description.strip() if description else None,
            sku=sku.strip() if sku else None,
            base_price_minor=base_price_minor,
            currency_code=currency_code.strip().upper(),
            price_display_mode=price_display_mode,
            tax_rate_bps=tax_rate_bps,
            is_featured=is_featured,
            display_order=display_order,
        )
        self.session.add(prod)
        await self.session.flush()
        return prod

    async def get_product(self, organization_id: UUID, product_id: UUID) -> MenuProduct:
        return await self._get_product(organization_id, product_id)

    async def update_product(
        self, *, organization_id: UUID, product_id: UUID, updates: dict[str, Any]
    ) -> MenuProduct:
        prod = await self._get_product(organization_id, product_id)
        if (
            "base_price_minor" in updates
            and updates["base_price_minor"] is not None
            and updates["base_price_minor"] < 0
        ):
            raise MenuDomainError("Base price cannot be negative.")
        if "category_id" in updates and updates["category_id"] is not None:
            target_cat = await self._get_category(organization_id, updates["category_id"])
            prod.category_id = target_cat.id
            prod.restaurant_id = target_cat.restaurant_id
        if "name" in updates:
            clean_name = (updates["name"] or "").strip()
            if not clean_name:
                raise MenuDomainError("Product name cannot be empty.")
            prod.name = clean_name
        if "slug" in updates and updates["slug"] is not None:
            clean_slug = updates["slug"].strip().lower()
            if not clean_slug:
                raise MenuDomainError("Product slug cannot be empty.")
            prod.slug = clean_slug
        if "currency_code" in updates and updates["currency_code"] is not None:
            prod.currency_code = str(updates["currency_code"]).strip().upper()
        for nullable_text in ("short_description", "description", "sku", "ingredient_description"):
            if nullable_text in updates:
                val = updates[nullable_text]
                setattr(
                    prod,
                    nullable_text,
                    val.strip() if isinstance(val, str) and val.strip() else None,
                )
        for key, value in updates.items():
            if key in {
                "category_id",
                "name",
                "slug",
                "currency_code",
                "short_description",
                "description",
                "sku",
                "ingredient_description",
            }:
                continue
            if value is not None and hasattr(prod, key):
                setattr(prod, key, value)
        prod.version += 1
        await self.session.flush()
        return prod

    async def delete_product(self, *, organization_id: UUID, product_id: UUID) -> None:
        prod = await self._get_product(organization_id, product_id)
        await self._delete_products_by_ids([prod.id])
        await self.session.flush()

    async def reorder_products(
        self, *, organization_id: UUID, category_id: UUID, items: list[dict[str, Any]]
    ) -> list[MenuProduct]:
        prods = await self.list_products(organization_id, category_id)
        by_id = {p.id: p for p in prods}
        self._apply_display_order(by_id, items, "Product")
        await self.session.flush()
        return sorted(prods, key=lambda p: (p.display_order, p.name))

    async def duplicate_product(
        self,
        *,
        organization_id: UUID,
        product_id: UUID,
        target_category_id: UUID | None = None,
        new_name: str | None = None,
        new_slug: str | None = None,
    ) -> MenuProduct:
        source = await self._get_product(organization_id, product_id)
        target_cat_id = source.category_id
        target_rest_id = source.restaurant_id
        if target_category_id is not None:
            target_cat = await self._get_category(organization_id, target_category_id)
            target_cat_id = target_cat.id
            target_rest_id = target_cat.restaurant_id

        clean_name = (new_name or f"{source.name} (Copy)").strip()
        if not clean_name:
            raise MenuDomainError("Product name cannot be empty.")
        clean_slug = (new_slug or f"{source.slug}-copy-{uuid4().hex[:6]}").strip().lower()
        cloned = MenuProduct(
            organization_id=organization_id,
            restaurant_id=target_rest_id,
            category_id=target_cat_id,
            name=clean_name,
            slug=clean_slug,
            short_description=source.short_description,
            description=source.description,
            sku=source.sku,
            base_price_minor=source.base_price_minor,
            currency_code=source.currency_code,
            price_display_mode=source.price_display_mode,
            tax_rate_bps=source.tax_rate_bps,
            is_featured=source.is_featured,
            display_order=source.display_order + 1,
            status=source.status,
            manual_availability=source.manual_availability,
            stock_mode=source.stock_mode,
            stock_quantity=source.stock_quantity,
            dietary_attributes=list(source.dietary_attributes or []),
            allergens=[dict(item) for item in (source.allergens or [])],
            ingredient_description=source.ingredient_description,
        )
        self.session.add(cloned)
        await self.session.flush()

        for vg in await self.list_variant_groups(organization_id, source.id):
            new_vg = ProductVariantGroup(
                organization_id=organization_id,
                restaurant_id=target_rest_id,
                product_id=cloned.id,
                name=vg["name"],
                selection_type=vg["selection_type"],
                is_required=vg["is_required"],
                min_selections=vg["min_selections"],
                max_selections=vg["max_selections"],
                display_order=vg["display_order"],
            )
            self.session.add(new_vg)
            await self.session.flush()
            for opt in vg["options"]:
                self.session.add(
                    ProductVariantOption(
                        organization_id=organization_id,
                        restaurant_id=target_rest_id,
                        variant_group_id=new_vg.id,
                        name=opt["name"],
                        price_adjustment_minor=opt["price_adjustment_minor"],
                        explicit_price_minor=opt.get("explicit_price_minor"),
                        is_available=opt["is_available"],
                        display_order=opt["display_order"],
                    )
                )

        for ag in await self.list_addon_groups(organization_id, source.id):
            new_ag = ProductAddonGroup(
                organization_id=organization_id,
                restaurant_id=target_rest_id,
                product_id=cloned.id,
                name=ag["name"],
                selection_type=ag["selection_type"],
                is_required=ag["is_required"],
                min_selections=ag["min_selections"],
                max_selections=ag["max_selections"],
                display_order=ag["display_order"],
            )
            self.session.add(new_ag)
            await self.session.flush()
            for opt in ag["options"]:
                self.session.add(
                    ProductAddonOption(
                        organization_id=organization_id,
                        restaurant_id=target_rest_id,
                        addon_group_id=new_ag.id,
                        name=opt["name"],
                        price_adjustment_minor=opt["price_adjustment_minor"],
                        is_available=opt["is_available"],
                        display_order=opt["display_order"],
                    )
                )

        media_res = await self.session.execute(
            select(MenuProductMedia)
            .where(
                MenuProductMedia.organization_id == organization_id,
                MenuProductMedia.product_id == source.id,
            )
            .order_by(MenuProductMedia.display_order.asc(), MenuProductMedia.created_at.asc())
        )
        for media_row in media_res.scalars().all():
            self.session.add(
                MenuProductMedia(
                    organization_id=organization_id,
                    restaurant_id=target_rest_id,
                    product_id=cloned.id,
                    media_asset_id=media_row.media_asset_id,
                    media_role=media_row.media_role,
                    display_order=media_row.display_order,
                    alt_text=media_row.alt_text,
                )
            )

        await self.session.flush()
        return cloned

    @staticmethod
    def _serialize_media_row(row: MenuProductMedia) -> dict[str, Any]:
        return {
            "id": str(row.id),
            "media_asset_id": str(row.media_asset_id),
            "media_role": row.media_role,
            "display_order": row.display_order,
            "alt_text": row.alt_text,
            "image_url": public_file_content_url(row.media_asset_id, variant="display"),
            "thumbnail_url": public_file_content_url(row.media_asset_id, variant="thumb"),
        }

    async def get_products_media_map(
        self, organization_id: UUID, product_ids: list[UUID]
    ) -> dict[UUID, list[dict[str, Any]]]:
        if not product_ids:
            return {}
        res = await self.session.execute(
            select(MenuProductMedia)
            .where(
                MenuProductMedia.organization_id == organization_id,
                MenuProductMedia.product_id.in_(product_ids),
            )
            .order_by(MenuProductMedia.display_order.asc(), MenuProductMedia.created_at.asc())
        )
        grouped: dict[UUID, list[dict[str, Any]]] = {pid: [] for pid in product_ids}
        for row in res.scalars().all():
            grouped.setdefault(row.product_id, []).append(self._serialize_media_row(row))
        return grouped

    async def list_product_media(
        self, organization_id: UUID, product_id: UUID
    ) -> list[dict[str, Any]]:
        await self._get_product(organization_id, product_id)
        media_map = await self.get_products_media_map(organization_id, [product_id])
        return media_map.get(product_id, [])

    async def attach_product_media(
        self,
        *,
        organization_id: UUID,
        product_id: UUID,
        media_asset_id: UUID,
        media_role: str = "primary",
        alt_text: str | None = None,
        display_order: int = 0,
    ) -> dict[str, Any]:
        prod = await self._get_product(organization_id, product_id)
        file_row = await self.session.get(FileModel, media_asset_id)
        if (
            not file_row
            or file_row.deleted_at is not None
            or file_row.organization_id != organization_id
        ):
            raise MenuNotFoundError("Media asset not found in this organization.")
        if not file_row.mime_type.startswith("image/"):
            raise MenuDomainError("Only image assets can be attached to menu items.")

        clean_role = media_role.strip().lower() or "primary"
        if clean_role == "primary":
            existing_primary = await self.session.execute(
                select(MenuProductMedia).where(
                    MenuProductMedia.organization_id == organization_id,
                    MenuProductMedia.product_id == prod.id,
                    MenuProductMedia.media_role == "primary",
                )
            )
            for idx, prev in enumerate(existing_primary.scalars().all(), start=1):
                prev.media_role = "gallery"
                prev.display_order = max(prev.display_order, idx)

        media = MenuProductMedia(
            organization_id=organization_id,
            restaurant_id=prod.restaurant_id,
            product_id=prod.id,
            media_asset_id=media_asset_id,
            media_role=clean_role,
            display_order=0 if clean_role == "primary" else display_order,
            alt_text=alt_text.strip() if alt_text and alt_text.strip() else prod.name,
        )
        self.session.add(media)
        prod.version += 1
        await self.session.flush()
        return self._serialize_media_row(media)

    async def delete_product_media(
        self,
        *,
        organization_id: UUID,
        product_id: UUID,
        media_id: UUID,
    ) -> None:
        prod = await self._get_product(organization_id, product_id)
        row = await self.session.get(MenuProductMedia, media_id)
        if not row or row.organization_id != organization_id or row.product_id != prod.id:
            raise MenuNotFoundError("Product media not found.")
        await self.session.delete(row)
        prod.version += 1
        await self.session.flush()

    async def list_variant_groups(
        self, organization_id: UUID, product_id: UUID
    ) -> list[dict[str, Any]]:
        return await self._list_option_groups(
            organization_id,
            product_id,
            group_model=ProductVariantGroup,
            option_model=ProductVariantOption,
            fk_attr="variant_group_id",
        )

    async def list_addon_groups(
        self, organization_id: UUID, product_id: UUID
    ) -> list[dict[str, Any]]:
        return await self._list_option_groups(
            organization_id,
            product_id,
            group_model=ProductAddonGroup,
            option_model=ProductAddonOption,
            fk_attr="addon_group_id",
        )

    async def delete_variant_group(self, *, organization_id: UUID, group_id: UUID) -> None:
        grp = await self.session.get(ProductVariantGroup, group_id)
        if not grp or grp.organization_id != organization_id:
            raise MenuNotFoundError("Variant group not found.")
        await self.session.execute(
            delete(ProductVariantOption).where(ProductVariantOption.variant_group_id == grp.id)
        )
        await self.session.delete(grp)
        await self.session.flush()

    async def delete_addon_group(self, *, organization_id: UUID, group_id: UUID) -> None:
        grp = await self.session.get(ProductAddonGroup, group_id)
        if not grp or grp.organization_id != organization_id:
            raise MenuNotFoundError("Add-on group not found.")
        await self.session.execute(
            delete(ProductAddonOption).where(ProductAddonOption.addon_group_id == grp.id)
        )
        await self.session.delete(grp)
        await self.session.flush()

    async def set_product_availability(
        self,
        *,
        organization_id: UUID,
        product_id: UUID,
        manual_availability: str,
        stock_mode: str | None = None,
        stock_quantity: int | None = None,
    ) -> MenuProduct:
        prod = await self._get_product(organization_id, product_id)
        prod.manual_availability = manual_availability.upper()
        if stock_mode is not None:
            prod.stock_mode = stock_mode.upper()
        if stock_quantity is not None:
            prod.stock_quantity = stock_quantity
        prod.version += 1
        await self.session.flush()
        return prod

    async def add_variant_group(
        self,
        *,
        organization_id: UUID,
        product_id: UUID,
        name: str,
        selection_type: str = "single",
        is_required: bool = True,
        min_selections: int = 1,
        max_selections: int = 1,
    ) -> ProductVariantGroup:
        prod = await self._get_product(organization_id, product_id)
        grp = ProductVariantGroup(
            organization_id=organization_id,
            restaurant_id=prod.restaurant_id,
            product_id=prod.id,
            name=name.strip(),
            selection_type=selection_type,
            is_required=is_required,
            min_selections=min_selections,
            max_selections=max_selections,
        )
        self.session.add(grp)
        await self.session.flush()
        return grp

    async def add_variant_option(
        self,
        *,
        organization_id: UUID,
        group_id: UUID,
        name: str,
        price_adjustment_minor: int = 0,
        explicit_price_minor: int | None = None,
    ) -> ProductVariantOption:
        grp = await self.session.get(ProductVariantGroup, group_id)
        if not grp or grp.organization_id != organization_id:
            raise MenuNotFoundError("Variant group not found.")
        opt = ProductVariantOption(
            organization_id=organization_id,
            restaurant_id=grp.restaurant_id,
            variant_group_id=grp.id,
            name=name.strip(),
            price_adjustment_minor=price_adjustment_minor,
            explicit_price_minor=explicit_price_minor,
        )
        self.session.add(opt)
        await self.session.flush()
        return opt

    async def add_addon_group(
        self,
        *,
        organization_id: UUID,
        product_id: UUID,
        name: str,
        selection_type: str = "multiple",
        is_required: bool = False,
        min_selections: int = 0,
        max_selections: int = 4,
    ) -> ProductAddonGroup:
        prod = await self._get_product(organization_id, product_id)
        grp = ProductAddonGroup(
            organization_id=organization_id,
            restaurant_id=prod.restaurant_id,
            product_id=prod.id,
            name=name.strip(),
            selection_type=selection_type,
            is_required=is_required,
            min_selections=min_selections,
            max_selections=max_selections,
        )
        self.session.add(grp)
        await self.session.flush()
        return grp

    async def add_addon_option(
        self,
        *,
        organization_id: UUID,
        group_id: UUID,
        name: str,
        price_adjustment_minor: int = 0,
    ) -> ProductAddonOption:
        grp = await self.session.get(ProductAddonGroup, group_id)
        if not grp or grp.organization_id != organization_id:
            raise MenuNotFoundError("Add-on group not found.")
        opt = ProductAddonOption(
            organization_id=organization_id,
            restaurant_id=grp.restaurant_id,
            addon_group_id=grp.id,
            name=name.strip(),
            price_adjustment_minor=price_adjustment_minor,
        )
        self.session.add(opt)
        await self.session.flush()
        return opt

    # ------------------------------------------------------------------
    # Duplication, Versioning, Publication & Public Delivery (P05-11, P05-12, P05-15)
    # ------------------------------------------------------------------
    async def duplicate_menu(
        self,
        *,
        organization_id: UUID,
        source_menu_id: UUID,
        new_name: str,
        new_slug: str,
    ) -> Menu:
        source = await self._get_menu(organization_id, source_menu_id)
        new_menu = await self.create_menu(
            organization_id=organization_id,
            restaurant_id=source.restaurant_id,
            name=new_name,
            slug=new_slug,
            description=source.description,
            menu_type=source.menu_type,
            is_default=False,
            display_order=source.display_order + 1,
            timezone=source.timezone,
        )

        cats = await self.list_categories(organization_id, source.id)
        cat_map: dict[UUID, MenuCategory] = {}
        for c in cats:
            cloned_cat = MenuCategory(
                organization_id=organization_id,
                restaurant_id=source.restaurant_id,
                menu_id=new_menu.id,
                name=c.name,
                description=c.description,
                display_order=c.display_order,
                is_visible=c.is_visible,
            )
            self.session.add(cloned_cat)
            await self.session.flush()
            cat_map[c.id] = cloned_cat

            prods = await self.list_products(organization_id, c.id)
            for p in prods:
                self.session.add(
                    MenuProduct(
                        organization_id=organization_id,
                        restaurant_id=source.restaurant_id,
                        category_id=cloned_cat.id,
                        name=p.name,
                        slug=f"{p.slug}-copy-{str(uuid4())[:6]}",
                        short_description=p.short_description,
                        description=p.description,
                        base_price_minor=p.base_price_minor,
                        currency_code=p.currency_code,
                        price_display_mode=p.price_display_mode,
                        tax_rate_bps=p.tax_rate_bps,
                        display_order=p.display_order,
                        dietary_attributes=list(p.dietary_attributes),
                        allergens=list(p.allergens),
                    )
                )
        await self.session.flush()
        return new_menu

    async def build_menu_snapshot(self, organization_id: UUID, menu_id: UUID) -> dict[str, Any]:
        menu = await self._get_menu(organization_id, menu_id)
        cats = await self.list_categories(organization_id, menu.id)
        cat_snapshots: list[dict[str, Any]] = []
        for c in cats:
            if not c.is_visible or c.status != "ACTIVE":
                continue
            prods = await self.list_products(organization_id, c.id)
            media_by_product = await self.get_products_media_map(
                organization_id, [p.id for p in prods]
            )
            prod_snapshots = []
            for p in prods:
                if p.status != "ACTIVE":
                    continue
                vg_res = await self.session.execute(
                    select(ProductVariantGroup)
                    .where(ProductVariantGroup.product_id == p.id)
                    .order_by(ProductVariantGroup.display_order.asc())
                )
                variant_groups_payload: list[dict[str, Any]] = []
                for vg in vg_res.scalars().all():
                    vo_res = await self.session.execute(
                        select(ProductVariantOption)
                        .where(
                            ProductVariantOption.variant_group_id == vg.id,
                            ProductVariantOption.is_available.is_(True),
                        )
                        .order_by(ProductVariantOption.display_order.asc())
                    )
                    v_opts = list(vo_res.scalars().all())
                    if v_opts:
                        variant_groups_payload.append(
                            {
                                "id": str(vg.id),
                                "name": vg.name,
                                "selection_type": vg.selection_type,
                                "is_required": vg.is_required,
                                "min_selections": vg.min_selections,
                                "max_selections": vg.max_selections,
                                "options": [
                                    {
                                        "id": str(vo.id),
                                        "name": vo.name,
                                        "price_adjustment_minor": vo.price_adjustment_minor,
                                        "explicit_price_minor": vo.explicit_price_minor,
                                    }
                                    for vo in v_opts
                                ],
                            }
                        )

                ag_res = await self.session.execute(
                    select(ProductAddonGroup)
                    .where(ProductAddonGroup.product_id == p.id)
                    .order_by(ProductAddonGroup.display_order.asc())
                )
                addon_groups_payload: list[dict[str, Any]] = []
                for ag in ag_res.scalars().all():
                    ao_res = await self.session.execute(
                        select(ProductAddonOption)
                        .where(
                            ProductAddonOption.addon_group_id == ag.id,
                            ProductAddonOption.is_available.is_(True),
                        )
                        .order_by(ProductAddonOption.display_order.asc())
                    )
                    a_opts = list(ao_res.scalars().all())
                    if a_opts:
                        addon_groups_payload.append(
                            {
                                "id": str(ag.id),
                                "name": ag.name,
                                "selection_type": ag.selection_type,
                                "is_required": ag.is_required,
                                "min_selections": ag.min_selections,
                                "max_selections": ag.max_selections,
                                "options": [
                                    {
                                        "id": str(ao.id),
                                        "name": ao.name,
                                        "price_minor": ao.price_adjustment_minor,
                                    }
                                    for ao in a_opts
                                ],
                            }
                        )

                media_items = media_by_product.get(p.id, [])
                primary_media = next(
                    (m for m in media_items if m.get("media_role") == "primary"),
                    media_items[0] if media_items else None,
                )
                prod_snapshots.append(
                    {
                        "id": str(p.id),
                        "name": p.name,
                        "slug": p.slug,
                        "short_description": p.short_description,
                        "description": p.description,
                        "base_price_minor": p.base_price_minor,
                        "currency_code": p.currency_code,
                        "dietary_attributes": p.dietary_attributes,
                        "allergens": p.allergens,
                        "image_url": primary_media["image_url"] if primary_media else None,
                        "thumbnail_url": primary_media["thumbnail_url"] if primary_media else None,
                        "alt_text": primary_media["alt_text"] if primary_media else None,
                        "media": media_items,
                        "available": resolve_product_availability(
                            lifecycle_status=p.status,
                            manual_availability=p.manual_availability,
                            stock_mode=p.stock_mode,
                            stock_quantity=p.stock_quantity,
                        ),
                        "variant_groups": variant_groups_payload,
                        "addon_groups": addon_groups_payload,
                    }
                )
            cat_snapshots.append(
                {
                    "id": str(c.id),
                    "name": c.name,
                    "description": c.description,
                    "display_order": c.display_order,
                    "products": prod_snapshots,
                }
            )
        return {
            "menu_id": str(menu.id),
            "name": menu.name,
            "slug": menu.slug,
            "description": menu.description,
            "menu_type": menu.menu_type,
            "timezone": menu.timezone,
            "categories": cat_snapshots,
        }

    async def publish_menu(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        actor_user_id: UUID,
    ) -> MenuVersion:
        menu = await self._get_menu(organization_id, menu_id)
        snapshot = await self.build_menu_snapshot(organization_id, menu_id)
        if not snapshot["categories"]:
            raise MenuDomainError("Cannot publish a menu with no visible active categories.")

        max_res = await self.session.execute(
            select(func.max(MenuVersion.version_number)).where(MenuVersion.menu_id == menu.id)
        )
        next_ver = int(max_res.scalar_one_or_none() or 0) + 1
        content_hash = hashlib.sha256(
            json.dumps(snapshot, sort_keys=True).encode("utf-8")
        ).hexdigest()

        version = MenuVersion(
            organization_id=organization_id,
            restaurant_id=menu.restaurant_id,
            menu_id=menu.id,
            version_number=next_ver,
            status="PUBLISHED",
            snapshot_json=snapshot,
            content_hash=content_hash,
            published_by=actor_user_id,
            published_at=datetime.now(UTC),
        )
        self.session.add(version)
        await self.session.flush()

        menu.published_version_id = version.id
        menu.status = "ACTIVE"
        menu.version += 1

        self.session.add(
            EventOutboxModel(
                event_type="menu.version.published",
                aggregate_type="menu",
                aggregate_id=str(menu.id),
                organization_id=organization_id,
                payload={
                    "menu_id": str(menu.id),
                    "version_id": str(version.id),
                    "version_number": next_ver,
                    "published_by": str(actor_user_id),
                },
            )
        )
        await self.session.flush()
        return version

    async def rollback_menu(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        target_version_id: UUID,
        actor_user_id: UUID,
    ) -> MenuVersion:
        menu = await self._get_menu(organization_id, menu_id)
        target = await self.session.get(MenuVersion, target_version_id)
        if not target or target.menu_id != menu.id or target.organization_id != organization_id:
            raise MenuNotFoundError("Target menu version not found.")

        max_res = await self.session.execute(
            select(func.max(MenuVersion.version_number)).where(MenuVersion.menu_id == menu.id)
        )
        next_ver = int(max_res.scalar_one_or_none() or 0) + 1
        new_version = MenuVersion(
            organization_id=organization_id,
            restaurant_id=menu.restaurant_id,
            menu_id=menu.id,
            version_number=next_ver,
            status="PUBLISHED",
            snapshot_json=dict(target.snapshot_json),
            content_hash=target.content_hash,
            published_by=actor_user_id,
            published_at=datetime.now(UTC),
        )
        self.session.add(new_version)
        await self.session.flush()
        menu.published_version_id = new_version.id
        menu.version += 1
        await self.session.flush()
        return new_version

    async def get_public_menus_by_restaurant_slug(
        self, restaurant_slug: str
    ) -> list[dict[str, Any]]:
        rest_res = await self.session.execute(
            select(Restaurant).where(
                Restaurant.slug == restaurant_slug.strip().lower(),
                Restaurant.status == RestaurantStatus.ACTIVE,
            )
        )
        restaurant = rest_res.scalar_one_or_none()
        if not restaurant:
            raise MenuNotFoundError("Public restaurant not found.")

        menus_res = await self.session.execute(
            select(Menu)
            .where(
                Menu.restaurant_id == restaurant.id,
                Menu.status == "ACTIVE",
                Menu.published_version_id.is_not(None),
            )
            .order_by(Menu.display_order.asc())
        )
        active_menus = list(menus_res.scalars().all())
        live_availability: dict[str, bool] = {}
        if active_menus:
            prod_rows = (
                await self.session.execute(
                    select(
                        MenuProduct.id,
                        MenuProduct.status,
                        MenuProduct.manual_availability,
                        MenuProduct.stock_mode,
                        MenuProduct.stock_quantity,
                    ).where(MenuProduct.restaurant_id == restaurant.id)
                )
            ).all()
            live_availability = {
                str(row.id): resolve_product_availability(
                    lifecycle_status=row.status,
                    manual_availability=row.manual_availability,
                    stock_mode=row.stock_mode,
                    stock_quantity=row.stock_quantity,
                )
                for row in prod_rows
            }

        results: list[dict[str, Any]] = []
        for m in active_menus:
            ver = await self.session.get(MenuVersion, m.published_version_id)
            if ver:
                snapshot = copy.deepcopy(ver.snapshot_json)
                if isinstance(snapshot, dict):
                    for cat in snapshot.get("categories") or []:
                        if not isinstance(cat, dict):
                            continue
                        for prod in cat.get("products") or []:
                            if not isinstance(prod, dict):
                                continue
                            pid = str(prod.get("id") or "")
                            if pid in live_availability:
                                prod["available"] = live_availability[pid]
                results.append(
                    {
                        "menu_id": str(m.id),
                        "version_id": str(ver.id),
                        "version_number": ver.version_number,
                        "snapshot": snapshot,
                    }
                )
        return results

    # ------------------------------------------------------------------
    # Bulk CSV Import & Export (P05-13)
    # ------------------------------------------------------------------
    async def create_csv_import_job(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        csv_text: str,
    ) -> MenuImportJob:
        menu = await self._get_menu(organization_id, menu_id)
        parsed = parse_menu_csv(csv_text)
        job = MenuImportJob(
            organization_id=organization_id,
            restaurant_id=menu.restaurant_id,
            menu_id=menu.id,
            status="VALIDATION_COMPLETED",
            total_rows=int(parsed["total_rows"]),
            valid_rows_count=len(parsed["valid_rows"]),
            invalid_rows_count=len(parsed["errors"]),
            parsed_payload=parsed,
        )
        self.session.add(job)
        await self.session.flush()
        return job

    async def export_menu_csv(self, organization_id: UUID, menu_id: UUID) -> str:
        cats = await self.list_categories(organization_id, menu_id)
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(
            ["category_name", "product_name", "description", "price", "currency", "sku", "status"]
        )
        for c in cats:
            prods = await self.list_products(organization_id, c.id)
            for p in prods:
                writer.writerow(
                    [
                        sanitize_csv_cell(c.name),
                        sanitize_csv_cell(p.name),
                        sanitize_csv_cell(p.short_description or ""),
                        f"{p.base_price_minor / 100:.2f}",
                        sanitize_csv_cell(p.currency_code),
                        sanitize_csv_cell(p.sku or ""),
                        sanitize_csv_cell(p.status),
                    ]
                )
        return output.getvalue()
