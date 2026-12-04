"""Tests for the idempotent MVP seed script."""

from __future__ import annotations

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.menu import Menu, MenuProduct, MenuVersion
from menu_it.database.models.restaurant import Restaurant
from menu_it.scripts.seed_mvp import seed_mvp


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
