"""End-to-end service tests for storefront variant/addon snapshots and table QR DINE_IN flow."""

from __future__ import annotations

from uuid import UUID

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch
from menu_it.database.models.menu import Menu, MenuProduct
from menu_it.database.models.organization import Organization
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.models.user import User
from menu_it.platform.cache.service import CacheService
from menu_it.scripts.seed_mvp import seed_mvp
from menu_it.services.menu_management import MenuManagementService
from menu_it.services.ordering import CartService, CheckoutService
from menu_it.services.publishing import PublishingService, invalidate_restaurant_storefront
from menu_it.services.table_operations import (
    DiningSessionService,
    FloorService,
    TableQRAssignmentService,
    TableService,
)


@pytest.mark.asyncio
async def test_published_menu_snapshot_includes_variants_and_addons_for_cart_checkout(
    db_session: AsyncSession,
) -> None:
    """Published storefront menus expose variants & add-ons accepted by CartService."""
    await seed_mvp(db_session)

    org = (
        await db_session.execute(
            select(Organization).where(Organization.slug == "pilot-hospitality")
        )
    ).scalar_one()
    owner = (
        await db_session.execute(select(User).where(User.email == "pilot-owner@menu-it.local"))
    ).scalar_one()
    branch = (
        await db_session.execute(select(Branch).where(Branch.slug == "main-branch"))
    ).scalar_one()
    menu = (await db_session.execute(select(Menu).where(Menu.slug == "all-day-menu"))).scalar_one()
    pizza = (
        await db_session.execute(select(MenuProduct).where(MenuProduct.slug == "margherita-pizza"))
    ).scalar_one()

    menu_svc = MenuManagementService(db_session)
    size_grp = await menu_svc.add_variant_group(
        organization_id=org.id,
        product_id=pizza.id,
        name="Crust Size",
        selection_type="single",
        is_required=True,
        min_selections=1,
        max_selections=1,
    )
    large_opt = await menu_svc.add_variant_option(
        organization_id=org.id,
        group_id=size_grp.id,
        name="Large",
        price_adjustment_minor=10000,
    )
    addon_grp = await menu_svc.add_addon_group(
        organization_id=org.id,
        product_id=pizza.id,
        name="Extra Toppings",
        selection_type="multiple",
        is_required=False,
        min_selections=0,
        max_selections=2,
    )
    cheese_opt = await menu_svc.add_addon_option(
        organization_id=org.id,
        group_id=addon_grp.id,
        name="Burrata Cheese",
        price_adjustment_minor=5000,
    )
    await menu_svc.publish_menu(
        organization_id=org.id,
        menu_id=menu.id,
        actor_user_id=owner.id,
    )

    storefront = await PublishingService(db_session).get_public_storefront("pilot-bistro")
    products = storefront["menus"][0]["snapshot"]["categories"][0]["products"]
    pizza_snapshot = next(item for item in products if item["id"] == str(pizza.id))

    assert len(pizza_snapshot["variant_groups"]) == 1
    assert pizza_snapshot["variant_groups"][0]["is_required"] is True
    assert pizza_snapshot["variant_groups"][0]["options"][0]["id"] == str(large_opt.id)
    assert len(pizza_snapshot["addon_groups"]) == 1
    assert pizza_snapshot["addon_groups"][0]["options"][0]["id"] == str(cheese_opt.id)
    assert pizza_snapshot["addon_groups"][0]["options"][0]["price_minor"] == 5000

    cart_svc = CartService(db_session)
    cart, guest_token = await cart_svc.create_cart(branch_id=branch.id)
    await cart_svc.add_item(
        cart_id=cart.id,
        product_id=UUID(pizza_snapshot["id"]),
        quantity=1,
        variant_option_ids=[UUID(pizza_snapshot["variant_groups"][0]["options"][0]["id"])],
        addon_selections=[(UUID(pizza_snapshot["addon_groups"][0]["options"][0]["id"]), 1)],
        special_instructions="Extra crisp",
        guest_token=guest_token,
    )
    summary = await cart_svc.get_cart_summary(cart_id=cart.id, guest_token=guest_token)
    assert summary["totals"]["subtotal_minor"] == 34900 + 10000 + 5000


@pytest.mark.asyncio
async def test_public_table_qr_resolution_exposes_open_dining_session_for_dine_in(
    db_session: AsyncSession,
) -> None:
    """Table QR resolution stays read-only when closed and enables DINE_IN checkout when open."""
    await seed_mvp(db_session)

    org = (
        await db_session.execute(
            select(Organization).where(Organization.slug == "pilot-hospitality")
        )
    ).scalar_one()
    owner = (
        await db_session.execute(select(User).where(User.email == "pilot-owner@menu-it.local"))
    ).scalar_one()
    restaurant = (
        await db_session.execute(select(Restaurant).where(Restaurant.slug == "pilot-bistro"))
    ).scalar_one()
    assert restaurant is not None
    branch = (
        await db_session.execute(select(Branch).where(Branch.slug == "main-branch"))
    ).scalar_one()
    pizza = (
        await db_session.execute(select(MenuProduct).where(MenuProduct.slug == "margherita-pizza"))
    ).scalar_one()

    floor = await FloorService(db_session).create_floor(
        organization_id=org.id,
        branch_id=branch.id,
        name="Main Hall",
        floor_number=1,
    )
    table = await TableService(db_session).create_table(
        organization_id=org.id,
        branch_id=branch.id,
        floor_id=floor.id,
        section_id=None,
        table_code="T-09",
        display_name="Window Table 9",
        capacity_min=1,
        capacity_max=4,
    )
    qr_svc = TableQRAssignmentService(db_session)
    assigned = await qr_svc.assign_qr_to_table(
        organization_id=org.id,
        table_id=table.id,
        actor_id=owner.id,
    )
    token = assigned["public_table_token"]

    unresolved = await qr_svc.resolve_public_table_token("pilot-bistro", token)
    assert unresolved["table_id"] == str(table.id)
    assert unresolved["table_code"] == "T-09"
    assert unresolved["dining_session_id"] is None

    session_obj = await DiningSessionService(db_session).open_session(
        organization_id=org.id,
        branch_id=branch.id,
        table_ids=[table.id],
        party_size=2,
        guest_name="Asha",
        actor_id=owner.id,
    )
    resolved = await qr_svc.resolve_public_table_token("pilot-bistro", token)
    assert resolved["dining_session_id"] == str(session_obj.id)

    cart_svc = CartService(db_session)
    cart, guest_token = await cart_svc.create_cart(branch_id=branch.id)
    await cart_svc.add_item(
        cart_id=cart.id,
        product_id=pizza.id,
        quantity=1,
        guest_token=guest_token,
    )
    submitted = await CheckoutService(db_session).submit_order(
        cart_id=cart.id,
        order_type="DINE_IN",
        idempotency_key="idem-table-qr-dinein-1",
        guest_token=guest_token,
        table_id=UUID(resolved["table_id"]),
        dining_session_id=UUID(resolved["dining_session_id"]),
        customer_name="Asha",
    )
    assert submitted["order_number"]
    assert submitted["tracking_token"]


@pytest.mark.asyncio
async def test_invalidate_restaurant_storefront_clears_cached_public_keys(
    db_session: AsyncSession,
) -> None:
    """Menu changes invalidate cached public storefront snapshots by restaurant ID."""
    await seed_mvp(db_session)

    org = (
        await db_session.execute(
            select(Organization).where(Organization.slug == "pilot-hospitality")
        )
    ).scalar_one()
    rest = (
        await db_session.execute(select(Restaurant).where(Restaurant.slug == "pilot-bistro"))
    ).scalar_one()

    class _MemoryCache:
        def __init__(self) -> None:
            self.items: dict[str, bytes | str] = {}

        async def get(self, key: str) -> bytes | str | None:
            return self.items.get(key)

        async def set(self, key: str, value: bytes | str, ttl_seconds: int = 300) -> None:
            self.items[key] = value

        async def delete(self, key: str) -> None:
            self.items.pop(key, None)

        async def delete_pattern(self, pattern: str) -> int:
            prefix = pattern.rstrip("*")
            matched = [k for k in self.items if k.startswith(prefix)]
            for key in matched:
                self.items.pop(key, None)
            return len(matched)

        async def exists(self, key: str) -> bool:
            return key in self.items

    cache = _MemoryCache()
    svc = CacheService(cache, enabled=True)
    await svc.set_json("menu-it:v1:public:storefront:pilot-bistro_default", {"cached": True})
    await svc.set_json("menu-it:v1:public:storefront:pilot-bistro_main-branch", {"cached": True})

    await invalidate_restaurant_storefront(db_session, svc, org.id, rest.id)

    assert await svc.get_json("menu-it:v1:public:storefront:pilot-bistro_default") is None
    assert await svc.get_json("menu-it:v1:public:storefront:pilot-bistro_main-branch") is None
