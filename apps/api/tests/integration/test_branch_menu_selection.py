"""Integration tests for branch overrides, menu selection, and cache invalidation."""

from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authentication.tokens import create_access_token
from menu_it.core.config import get_settings
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.sessions.service import SessionService


class _StubStorefrontCache:
    def __init__(self) -> None:
        self.store: dict[str, object] = {}

    async def get_json(self, key: str):
        return self.store.get(key)

    async def set_json(self, key: str, value: object, ttl_seconds: int = 300) -> None:
        self.store[key] = value

    async def delete(self, key: str) -> None:
        self.store.pop(key, None)

    async def delete_pattern(self, pattern: str) -> None:
        prefix = pattern.rstrip("*")
        for k in [key for key in self.store if key.startswith(prefix)]:
            self.store.pop(k, None)


@pytest.mark.asyncio
async def test_branch_menu_selection_overrides_and_cache_invalidation(
    authed_client,
    db_session: AsyncSession,
) -> None:
    settings = get_settings()
    stub_cache = _StubStorefrontCache()
    authed_client.app.state.cache = stub_cache

    org = Organization(
        name=f"MultiBranch Org {uuid4().hex[:6]}",
        slug=f"mb-org-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()

    email = f"branch-owner-{uuid4().hex[:6]}@menuit.dev"
    user = User(
        email=email,
        normalized_email=email,
        display_name="Branch Owner",
        status=UserStatus.ACTIVE,
        email_verified=True,
    )
    db_session.add(user)
    await db_session.flush()

    db_session.add(
        OrganizationMembership(
            organization_id=org.id,
            user_id=user.id,
            role=OrganizationRole.OWNER,
            status=MembershipStatus.ACTIVE,
        )
    )

    rest = Restaurant(
        organization_id=org.id,
        name="City Bistro",
        slug=f"city-bistro-{uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()

    downtown = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Downtown Flagship",
        slug="downtown",
        phone="+1 555 0100",
        city="Bengaluru",
        status=BranchStatus.ACTIVE,
    )
    airport = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Airport Kiosk",
        slug="airport",
        phone="+1 555 0101",
        city="Bengaluru",
        status=BranchStatus.ACTIVE,
    )
    db_session.add_all([downtown, airport])
    await db_session.flush()

    sess, _ = await SessionService(db_session).create_session(user_id=user.id)
    await db_session.commit()

    token = create_access_token(
        user_id=user.id,
        session_id=sess.id,
        signing_key=settings.auth_secret_key,
        algorithm=settings.auth_jwt_algorithm,
        issuer=settings.auth_issuer,
        audience=settings.auth_audience,
        ttl_seconds=900,
    )
    headers = {"Authorization": f"Bearer {token}", "X-Organization-ID": str(org.id)}

    # Restaurant default services: DINE_IN + DELIVERY
    svc_res = authed_client.put(
        f"/api/v1/restaurants/{rest.id}/services",
        headers=headers,
        json={
            "modes": [
                {"service_type": "DINE_IN", "enabled": True},
                {"service_type": "DELIVERY", "enabled": True},
            ]
        },
    )
    assert svc_res.status_code == 200

    # Create & publish two menus: All Day + Lunch Express
    all_day_menu = authed_client.post(
        f"/api/v1/restaurants/{rest.id}/menus",
        headers=headers,
        json={"name": "All Day Menu", "slug": "all-day", "is_default": True},
    ).json()["data"]
    lunch_menu = authed_client.post(
        f"/api/v1/restaurants/{rest.id}/menus",
        headers=headers,
        json={"name": "Lunch Express", "slug": "lunch-express"},
    ).json()["data"]

    for idx, m in enumerate([all_day_menu, lunch_menu]):
        cat = authed_client.post(
            f"/api/v1/menus/{m['id']}/categories",
            headers=headers,
            json={"name": f"Category {idx}"},
        ).json()["data"]
        prod_res = authed_client.post(
            f"/api/v1/categories/{cat['id']}/products",
            headers=headers,
            json={"name": f"Dish {idx}", "slug": f"dish-{idx}", "base_price_minor": 19900},
        )
        assert prod_res.status_code == 201
        assert (
            authed_client.post(f"/api/v1/menus/{m['id']}/activate", headers=headers).status_code
            == 200
        )
        assert (
            authed_client.post(f"/api/v1/menus/{m['id']}/publish", headers=headers).status_code
            == 200
        )

    assert (
        authed_client.post(
            f"/api/v1/restaurants/{rest.id}/publish",
            headers=headers,
            json={"public_slug": rest.slug},
        ).status_code
        == 200
    )

    # Warm storefront caches for default and ?branch=airport
    base_sf = authed_client.get(f"/api/v1/public/storefront/{rest.slug}")
    assert base_sf.status_code == 200
    assert len(base_sf.json()["data"]["menus"]) == 2

    airport_sf_before = authed_client.get(f"/api/v1/public/storefront/{rest.slug}?branch=airport")
    assert airport_sf_before.status_code == 200
    assert len(airport_sf_before.json()["data"]["menus"]) == 2

    # Apply branch overrides + menu selection to airport
    patch_airport = authed_client.patch(
        f"/api/v1/branches/{airport.id}/configuration?restaurant_id={rest.id}",
        headers=headers,
        json={
            "display_name_override": "City Bistro Airport Express",
            "public_phone_override": "+1 555 0999",
            "service_override_enabled": True,
            "settings": {
                "menu_ids": [lunch_menu["id"]],
                "default_menu_id": lunch_menu["id"],
            },
        },
    )
    assert patch_airport.status_code == 200

    put_airport_svcs = authed_client.put(
        f"/api/v1/branches/{airport.id}/services?restaurant_id={rest.id}",
        headers=headers,
        json={
            "modes": [
                {"service_type": "PICKUP", "enabled": True},
                {"service_type": "DELIVERY", "enabled": False},
            ]
        },
    )
    assert put_airport_svcs.status_code == 200

    put_airport_hours = authed_client.put(
        f"/api/v1/branches/{airport.id}/hours?restaurant_id={rest.id}",
        headers=headers,
        json={
            "days": [
                {
                    "day_of_week": 0,
                    "is_closed": False,
                    "intervals": [{"opens_at": "06:30:00", "closes_at": "15:00:00"}],
                },
                {
                    "day_of_week": 1,
                    "is_closed": True,
                    "intervals": [],
                },
            ]
        },
    )
    assert put_airport_hours.status_code == 200

    # Verify effective config endpoint exposes branch overrides + settings
    eff_res = authed_client.get(
        f"/api/v1/branches/{airport.id}/configuration?restaurant_id={rest.id}",
        headers=headers,
    )
    assert eff_res.status_code == 200
    eff_data = eff_res.json()["data"]
    assert eff_data["display_name"] == "City Bistro Airport Express"
    assert eff_data["public_phone"] == "+1 555 0999"
    assert eff_data["display_name_override"] == "City Bistro Airport Express"
    assert eff_data["service_override_enabled"] is True
    assert eff_data["schedule_override_enabled"] is True
    assert eff_data["weekly_hours"]["0"][0]["opens_at"] == "06:30"
    assert eff_data["settings"]["menu_ids"] == [lunch_menu["id"]]
    assert "PICKUP" in eff_data["enabled_services"]
    assert "DELIVERY" not in eff_data["enabled_services"]

    # Cache invalidation occurred: airport storefront now serves only Lunch Express & overrides
    airport_sf_after = authed_client.get(f"/api/v1/public/storefront/{rest.slug}?branch=airport")
    assert airport_sf_after.status_code == 200
    airport_data = airport_sf_after.json()["data"]
    assert [m["menu_id"] for m in airport_data["menus"]] == [lunch_menu["id"]]
    assert airport_data["active_branch"]["display_name_override"] == "City Bistro Airport Express"
    assert airport_data["active_branch"]["public_phone_override"] == "+1 555 0999"
    assert airport_data["active_branch"]["service_override_enabled"] is True
    assert airport_data["active_branch"]["schedule_override_enabled"] is True
    assert airport_data["weekly_hours"]["0"][0]["opens_at"] == "06:30"
    assert "1" not in airport_data["weekly_hours"]
    assert "PICKUP" in airport_data["enabled_services"]
    assert "DELIVERY" not in airport_data["enabled_services"]

    # Configure downtown with default_menu_id only -> reorders Lunch Express first
    patch_downtown = authed_client.patch(
        f"/api/v1/branches/{downtown.id}/configuration?restaurant_id={rest.id}",
        headers=headers,
        json={
            "settings": {
                "menu_ids": None,
                "default_menu_id": lunch_menu["id"],
            }
        },
    )
    assert patch_downtown.status_code == 200
    downtown_sf = authed_client.get(f"/api/v1/public/storefront/{rest.slug}?branch=downtown")
    assert downtown_sf.status_code == 200
    downtown_menus = downtown_sf.json()["data"]["menus"]
    assert len(downtown_menus) == 2
    assert downtown_menus[0]["menu_id"] == lunch_menu["id"]

    # Reset airport overrides -> restores all menus and clears overrides
    reset_res = authed_client.post(
        f"/api/v1/branches/{airport.id}/configuration/reset?restaurant_id={rest.id}",
        headers=headers,
        json={"reset_schedule": True, "reset_services": True, "reset_menus": True},
    )
    assert reset_res.status_code == 200
    airport_sf_reset = authed_client.get(f"/api/v1/public/storefront/{rest.slug}?branch=airport")
    assert airport_sf_reset.status_code == 200
    assert len(airport_sf_reset.json()["data"]["menus"]) == 2
    assert airport_sf_reset.json()["data"]["active_branch"]["display_name_override"] is None
