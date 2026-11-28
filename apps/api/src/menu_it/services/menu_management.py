"""Phase 05 Menu Management application service (P05-01 through P05-15)."""

import csv
import hashlib
import io
import json
from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.event_outbox import EventOutboxModel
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
    calculate_item_price_minor,
    detect_category_cycle,
    parse_menu_csv,
    resolve_product_availability,
    sanitize_csv_cell,
)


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

    # ------------------------------------------------------------------
    # Menus (P05-01)
    # ------------------------------------------------------------------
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
        for key, value in updates.items():
            if value is not None and hasattr(menu, key):
                setattr(menu, key, value)
        menu.version += 1
        await self.session.flush()
        return menu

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

    async def reorder_categories(
        self,
        *,
        organization_id: UUID,
        menu_id: UUID,
        items: list[dict[str, Any]],
    ) -> list[MenuCategory]:
        cats = await self.list_categories(organization_id, menu_id)
        by_id = {c.id: c for c in cats}
        for entry in items:
            cid = UUID(str(entry["id"]))
            if cid not in by_id:
                raise MenuDomainError(f"Category '{cid}' does not belong to this menu.")
            by_id[cid].display_order = int(entry["display_order"])
        await self.session.flush()
        return sorted(cats, key=lambda c: c.display_order)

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

    async def update_product(
        self, *, organization_id: UUID, product_id: UUID, updates: dict[str, Any]
    ) -> MenuProduct:
        prod = await self._get_product(organization_id, product_id)
        if "base_price_minor" in updates and updates["base_price_minor"] is not None:
            if updates["base_price_minor"] < 0:
                raise MenuDomainError("Base price cannot be negative.")
        for key, value in updates.items():
            if value is not None and hasattr(prod, key):
                setattr(prod, key, value)
        prod.version += 1
        await self.session.flush()
        return prod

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
            prod_snapshots = [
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
                    "available": resolve_product_availability(
                        lifecycle_status=p.status,
                        manual_availability=p.manual_availability,
                        stock_mode=p.stock_mode,
                        stock_quantity=p.stock_quantity,
                    ),
                }
                for p in prods
                if p.status == "ACTIVE"
            ]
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

    async def get_public_menus_by_restaurant_slug(self, restaurant_slug: str) -> list[dict[str, Any]]:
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
        results: list[dict[str, Any]] = []
        for m in menus_res.scalars().all():
            ver = await self.session.get(MenuVersion, m.published_version_id)
            if ver:
                results.append(
                    {
                        "version_id": str(ver.id),
                        "version_number": ver.version_number,
                        "snapshot": ver.snapshot_json,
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
        writer.writerow(["category_name", "product_name", "description", "price", "currency", "sku", "status"])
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
