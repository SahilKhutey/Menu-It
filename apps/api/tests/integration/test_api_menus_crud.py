"""Integration tests for full Phase 02 menu, category, product, variant, and add-on CRUD."""

from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authentication.tokens import create_access_token
from menu_it.core.config import get_settings
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.sessions.service import SessionService


async def _seed_org_restaurant_headers(db_session: AsyncSession) -> tuple[dict[str, str], str]:
    settings = get_settings()
    org = Organization(
        name=f"Menu Org {uuid4().hex[:6]}",
        slug=f"menu-org-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()

    email = f"chef-{uuid4().hex[:6]}@menuit.dev"
    user = User(
        email=email,
        normalized_email=email,
        display_name="Head Chef",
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
        name="Spice Garden",
        slug=f"spice-garden-{uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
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
    return {"Authorization": f"Bearer {token}", "X-Organization-ID": str(org.id)}, str(rest.id)


@pytest.mark.asyncio
async def test_menu_category_product_crud_and_tenant_isolation(
    authed_client,
    db_session: AsyncSession,
) -> None:
    headers_a, rest_id_a = await _seed_org_restaurant_headers(db_session)
    headers_b, _ = await _seed_org_restaurant_headers(db_session)

    # 1. Create two menus and verify GET + PATCH + conflict + DELETE
    m1_res = authed_client.post(
        f"/api/v1/restaurants/{rest_id_a}/menus",
        headers=headers_a,
        json={"name": "All Day", "slug": "all-day", "menu_type": "GENERAL"},
    )
    assert m1_res.status_code == 201
    m1 = m1_res.json()["data"]

    m2_res = authed_client.post(
        f"/api/v1/restaurants/{rest_id_a}/menus",
        headers=headers_a,
        json={"name": "Dinner", "slug": "dinner", "menu_type": "DINNER"},
    )
    assert m2_res.status_code == 201
    m2 = m2_res.json()["data"]

    assert authed_client.get(f"/api/v1/menus/{m1['id']}", headers=headers_a).status_code == 200
    assert authed_client.get(f"/api/v1/menus/{m1['id']}", headers=headers_b).status_code == 404

    patch_menu_res = authed_client.patch(
        f"/api/v1/menus/{m1['id']}",
        headers=headers_a,
        json={"name": "All Day Updated", "description": "Fresh favorites", "is_default": True},
    )
    assert patch_menu_res.status_code == 200
    assert patch_menu_res.json()["data"]["name"] == "All Day Updated"
    assert patch_menu_res.json()["data"]["is_default"] is True

    # Slug collision returns 409
    assert (
        authed_client.patch(
            f"/api/v1/menus/{m1['id']}",
            headers=headers_a,
            json={"slug": "dinner"},
        ).status_code
        == 409
    )

    # 2. Categories: create, update, reorder, delete
    c1 = authed_client.post(
        f"/api/v1/menus/{m1['id']}/categories",
        headers=headers_a,
        json={"name": "Starters", "display_order": 0},
    ).json()["data"]
    c2 = authed_client.post(
        f"/api/v1/menus/{m1['id']}/categories",
        headers=headers_a,
        json={"name": "Mains", "display_order": 1},
    ).json()["data"]

    upd_c1 = authed_client.patch(
        f"/api/v1/categories/{c1['id']}",
        headers=headers_a,
        json={"name": "Small Plates", "description": "Shareable bites", "is_visible": True},
    )
    assert upd_c1.status_code == 200
    assert upd_c1.json()["data"]["name"] == "Small Plates"

    reordered_cats = authed_client.post(
        f"/api/v1/menus/{m1['id']}/categories/reorder",
        headers=headers_a,
        json={
            "items": [{"id": c2["id"], "display_order": 0}, {"id": c1["id"], "display_order": 1}]
        },
    )
    assert reordered_cats.status_code == 200
    assert [c["id"] for c in reordered_cats.json()["data"]] == [c2["id"], c1["id"]]

    # 3. Products: create, get, patch, dietary, variants, addons, duplicate, reorder, delete
    p1 = authed_client.post(
        f"/api/v1/categories/{c1['id']}/products",
        headers=headers_a,
        json={
            "name": "Paneer Tikka",
            "slug": "paneer-tikka",
            "base_price_minor": 32000,
            "currency_code": "INR",
            "short_description": "Char-grilled cottage cheese",
        },
    ).json()["data"]

    assert authed_client.get(f"/api/v1/products/{p1['id']}", headers=headers_a).status_code == 200
    assert authed_client.get(f"/api/v1/products/{p1['id']}", headers=headers_b).status_code == 404

    upd_p1 = authed_client.patch(
        f"/api/v1/products/{p1['id']}",
        headers=headers_a,
        json={"base_price_minor": 35000, "is_featured": True},
    )
    assert upd_p1.status_code == 200
    assert upd_p1.json()["data"]["base_price_minor"] == 35000
    assert upd_p1.json()["data"]["is_featured"] is True

    diet_p1 = authed_client.put(
        f"/api/v1/products/{p1['id']}/dietary",
        headers=headers_a,
        json={
            "dietary_attributes": ["VEGETARIAN", "GLUTEN_FREE"],
            "allergens": [{"allergen_code": "DAIRY", "declaration": "contains"}],
            "ingredient_description": "Paneer, yogurt, spices",
        },
    )
    assert diet_p1.status_code == 200
    assert diet_p1.json()["data"]["dietary_attributes"] == ["VEGETARIAN", "GLUTEN_FREE"]
    assert diet_p1.json()["data"]["ingredient_description"] == "Paneer, yogurt, spices"

    vg = authed_client.post(
        f"/api/v1/products/{p1['id']}/variant-groups",
        headers=headers_a,
        json={"name": "Portion"},
    ).json()["data"]
    assert (
        authed_client.post(
            f"/api/v1/variant-groups/{vg['id']}/options",
            headers=headers_a,
            json={"name": "Full Plate", "price_adjustment_minor": 12000},
        ).status_code
        == 200
    )
    ag = authed_client.post(
        f"/api/v1/products/{p1['id']}/addon-groups",
        headers=headers_a,
        json={"name": "Dips"},
    ).json()["data"]
    assert (
        authed_client.post(
            f"/api/v1/addon-groups/{ag['id']}/options",
            headers=headers_a,
            json={"name": "Mint Chutney", "price_adjustment_minor": 3000},
        ).status_code
        == 200
    )
    assert (
        len(
            authed_client.get(
                f"/api/v1/products/{p1['id']}/variant-groups", headers=headers_a
            ).json()["data"]
        )
        == 1
    )
    assert (
        len(
            authed_client.get(
                f"/api/v1/products/{p1['id']}/addon-groups", headers=headers_a
            ).json()["data"]
        )
        == 1
    )

    dup_p = authed_client.post(
        f"/api/v1/products/{p1['id']}/duplicate",
        headers=headers_a,
        json={"name": "Paneer Tikka Family"},
    )
    assert dup_p.status_code == 201
    p2 = dup_p.json()["data"]
    assert p2["name"] == "Paneer Tikka Family"
    assert (
        len(
            authed_client.get(
                f"/api/v1/products/{p2['id']}/variant-groups", headers=headers_a
            ).json()["data"]
        )
        == 1
    )
    assert (
        len(
            authed_client.get(
                f"/api/v1/products/{p2['id']}/addon-groups", headers=headers_a
            ).json()["data"]
        )
        == 1
    )

    reordered_prods = authed_client.post(
        f"/api/v1/categories/{c1['id']}/products/reorder",
        headers=headers_a,
        json={
            "items": [{"id": p2["id"], "display_order": 0}, {"id": p1["id"], "display_order": 1}]
        },
    )
    assert reordered_prods.status_code == 200
    assert [p["id"] for p in reordered_prods.json()["data"]] == [p2["id"], p1["id"]]

    # Delete product, category, and menus cleanly
    assert (
        authed_client.delete(f"/api/v1/products/{p2['id']}", headers=headers_a).status_code == 200
    )
    assert authed_client.get(f"/api/v1/products/{p2['id']}", headers=headers_a).status_code == 404
    assert (
        authed_client.delete(f"/api/v1/categories/{c1['id']}", headers=headers_a).status_code == 200
    )
    assert authed_client.delete(f"/api/v1/menus/{m1['id']}", headers=headers_a).status_code == 200
    assert authed_client.delete(f"/api/v1/menus/{m2['id']}", headers=headers_a).status_code == 200
    assert authed_client.get(f"/api/v1/menus/{m1['id']}", headers=headers_a).status_code == 404
