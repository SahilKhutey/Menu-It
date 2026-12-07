"""Tests for the idempotent MVP seed script."""

from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.menu import Menu, MenuProduct, MenuVersion
from menu_it.database.models.restaurant import Restaurant
from menu_it.scripts.seed_mvp import seed_mvp
from menu_it.services.publishing import PublishingService


@pytest.mark.asyncio
async def test_seed_mvp_is_idempotent(db_session: AsyncSession) -> None:
    """Verify seed_mvp is idempotent for pilot restaurant and published menu."""
    first = await seed_mvp(db_session)
    second = await seed_mvp(db_session)

    assert first == second
    assert first["restaurant_slug"] == "pilot-bistro"

    rest_count = await db_session.scalar(
        select(func.count()).select_from(Restaurant).where(Restaurant.slug == "pilot-bistro")
    )
    menu_count = await db_session.scalar(select(func.count()).select_from(Menu))
    product_count = await db_session.scalar(select(func.count()).select_from(MenuProduct))
    version_count = await db_session.scalar(select(func.count()).select_from(MenuVersion))

    assert rest_count == 1
    assert menu_count == 1
    assert product_count == 2
    assert version_count == 1

    publishing = PublishingService(db_session)
    storefront = await publishing.get_public_storefront("pilot-bistro")
    assert storefront["public_slug"] == "pilot-bistro"
    assert storefront["display_name"] == "Pilot Bistro"
    assert "DINE_IN" in storefront["enabled_services"]
    assert len(storefront["menus"]) == 1
    menu_products = storefront["menus"][0]["snapshot"]["categories"][0]["products"]
    assert {item["name"] for item in menu_products} == {"Margherita Pizza", "Paneer Tikka"}

    slugs = await publishing.list_published_slugs()
    assert any(
        entry["public_slug"] == "pilot-bistro" and entry["display_name"] == "Pilot Bistro"
        for entry in slugs
    )

    qr = await publishing.resolve_public_qr("pilot-main")
    assert qr["public_slug"] == "pilot-bistro"
    assert qr["target_url"] == "/r/pilot-bistro?branch=main-branch&qr=pilot-main"
