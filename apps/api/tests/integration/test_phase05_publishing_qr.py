"""Integration tests for Phase 05 publishing, PNG/SVG QR generation, and cache invalidation."""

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


class _StubCache:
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
async def test_qr_png_svg_downloads_and_storefront_cache_invalidation(
    authed_client,
    db_session: AsyncSession,
) -> None:
    settings = get_settings()
    org = Organization(
        name=f"QR Org {uuid4().hex[:6]}",
        slug=f"qr-org-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()

    email = f"qr-{uuid4().hex[:6]}@menuit.dev"
    user = User(
        email=email,
        normalized_email=email,
        display_name="QR Owner",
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
        name="Bistro QR",
        slug=f"bistro-qr-{uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()

    branch = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Patio Branch",
        slug="patio",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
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

    # 1. Configure menu, publish restaurant & menu, then create QR code with branch
    menu = authed_client.post(
        f"/api/v1/restaurants/{rest.id}/menus",
        headers=headers,
        json={"name": "QR Menu", "slug": "qr-menu"},
    ).json()["data"]
    cat = authed_client.post(
        f"/api/v1/menus/{menu['id']}/categories",
        headers=headers,
        json={"name": "Mains"},
    ).json()["data"]
    pasta_res = authed_client.post(
        f"/api/v1/categories/{cat['id']}/products",
        headers=headers,
        json={"name": "Pasta", "slug": "pasta", "base_price_minor": 28000},
    )
    assert pasta_res.status_code == 201
    pasta = pasta_res.json()["data"]
    assert (
        authed_client.post(f"/api/v1/menus/{menu['id']}/activate", headers=headers).status_code
        == 200
    )
    assert (
        authed_client.post(f"/api/v1/menus/{menu['id']}/publish", headers=headers).status_code
        == 200
    )

    pub_rest = authed_client.post(
        f"/api/v1/restaurants/{rest.id}/publish",
        headers=headers,
        json={"public_slug": rest.slug},
    )
    assert pub_rest.status_code == 200

    qr_res = authed_client.post(
        f"/api/v1/restaurants/{rest.id}/qr-codes",
        headers=headers,
        json={
            "label": "Patio Table 4",
            "target_type": "table",
            "branch_id": str(branch.id),
            "table_number": "4",
        },
    )
    assert qr_res.status_code == 201
    qr = qr_res.json()["data"]

    svg_res = authed_client.get(
        f"/api/v1/restaurants/{rest.id}/qr-codes/{qr['id']}/svg", headers=headers
    )
    assert svg_res.status_code == 200
    assert "image/svg+xml" in svg_res.headers["content-type"]
    assert "<svg" in svg_res.text

    png_res = authed_client.get(
        f"/api/v1/restaurants/{rest.id}/qr-codes/{qr['id']}/png", headers=headers
    )
    assert png_res.status_code == 200
    assert png_res.headers["content-type"] == "image/png"
    assert png_res.content[:8] == b"\x89PNG\r\n\x1a\n"

    # 2. Verify cache invalidation on appearance update & menu update
    stub_cache = _StubCache()
    orig_cache = getattr(authed_client.app.state, "cache", None)
    authed_client.app.state.cache = stub_cache
    try:
        cache_key = f"menu-it:v1:public:storefront:{rest.slug}_default"
        stub_cache.store[cache_key] = {"stale": True}
        app_res = authed_client.put(
            f"/api/v1/restaurants/{rest.id}/menu-appearance",
            headers=headers,
            json={
                "layout": "editorial",
                "columns_mobile": 1,
                "columns_tablet": 2,
                "columns_desktop": 3,
            },
        )
        assert app_res.status_code == 200
        assert cache_key not in stub_cache.store

        # 3. Verify live item availability update invalidates cache & updates public menu
        stub_cache.store[cache_key] = {"stale": True}
        avail_res = authed_client.patch(
            f"/api/v1/products/{pasta['id']}/availability",
            headers=headers,
            json={"manual_availability": "OUT_OF_STOCK"},
        )
        assert avail_res.status_code == 200
        assert cache_key not in stub_cache.store
        pub_sf = authed_client.get(f"/api/v1/public/storefront/{rest.slug}")
        assert pub_sf.status_code == 200
        pub_items = pub_sf.json()["data"]["menus"][0]["snapshot"]["categories"][0]["products"]
        assert pub_items[0]["available"] is False
    finally:
        authed_client.app.state.cache = orig_cache
