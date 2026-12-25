"""Integration tests for Phase 03 image variants, public vs private file access, and dish media."""

import io
from uuid import uuid4

import pytest
from PIL import Image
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


def _make_png_bytes(width: int = 1600, height: int = 1200) -> bytes:
    img = Image.new("RGB", (width, height), color=(210, 90, 40))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


async def _seed_tenant_user(db_session: AsyncSession) -> tuple[dict[str, str], str]:
    settings = get_settings()
    org = Organization(
        name=f"Media Org {uuid4().hex[:6]}",
        slug=f"media-org-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()

    email = f"media-{uuid4().hex[:6]}@menuit.dev"
    user = User(
        email=email,
        normalized_email=email,
        display_name="Media Admin",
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
        name="Coastal Kitchen",
        slug=f"coastal-{uuid4().hex[:6]}",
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
    return (
        {"Authorization": f"Bearer {token}", "X-Organization-ID": str(org.id)},
        str(rest.id),
        rest.slug,
    )


@pytest.mark.asyncio
async def test_public_media_variants_and_cross_tenant_isolation(
    authed_client,
    db_session: AsyncSession,
) -> None:
    headers_a, rest_id_a, rest_slug_a = await _seed_tenant_user(db_session)
    headers_b, _, _ = await _seed_tenant_user(db_session)

    large_png = _make_png_bytes(1800, 1200)

    # 1. Upload PUBLIC dish photo (Org A) and TENANT_PRIVATE receipt/doc (Org A)
    pub_upload = authed_client.post(
        "/api/v1/files",
        headers=headers_a,
        files={"file": ("dish.png", io.BytesIO(large_png), "image/png")},
        data={"visibility": "public"},
    )
    assert pub_upload.status_code == 201
    pub_file = pub_upload.json()["data"]
    assert pub_file["content_url"] == f"/api/v1/files/{pub_file['id']}/content?variant=display"

    priv_upload = authed_client.post(
        "/api/v1/files",
        headers=headers_a,
        files={"file": ("private.png", io.BytesIO(large_png), "image/png")},
        data={"visibility": "tenant_private"},
    )
    assert priv_upload.status_code == 201
    priv_id = priv_upload.json()["data"]["id"]

    # 2. Anonymous customer CAN read PUBLIC file + resized variants
    anon_meta = authed_client.get(f"/api/v1/files/{pub_file['id']}")
    assert anon_meta.status_code == 200

    thumb_res = authed_client.get(f"/api/v1/files/{pub_file['id']}/content?variant=thumb")
    assert thumb_res.status_code == 200
    assert thumb_res.headers["cache-control"] == "public, max-age=86400"
    with Image.open(io.BytesIO(thumb_res.content)) as thumb_img:
        assert max(thumb_img.size) <= 360

    display_res = authed_client.get(f"/api/v1/files/{pub_file['id']}/content?variant=display")
    assert display_res.status_code == 200
    with Image.open(io.BytesIO(display_res.content)) as disp_img:
        assert max(disp_img.size) <= 1200

    # 3. Anonymous & cross-tenant callers CANNOT read TENANT_PRIVATE (even if header spoofed)
    assert authed_client.get(f"/api/v1/files/{priv_id}/content").status_code == 403
    assert (
        authed_client.get(
            f"/api/v1/files/{priv_id}/content",
            headers={"X-Organization-ID": headers_a["X-Organization-ID"]},
        ).status_code
        == 403
    )
    assert (
        authed_client.get(
            f"/api/v1/files/{priv_id}/content",
            headers=headers_b,
        ).status_code
        == 403
    )
    assert (
        authed_client.get(
            f"/api/v1/files/{priv_id}/content",
            headers={
                "Authorization": headers_b["Authorization"],
                "X-Organization-ID": headers_a["X-Organization-ID"],
            },
        ).status_code
        == 403
    )

    # 4. Attach PUBLIC photo to item and check snapshot + duplicate + delete
    menu = authed_client.post(
        f"/api/v1/restaurants/{rest_id_a}/menus",
        headers=headers_a,
        json={"name": "Coastal Menu", "slug": "coastal-menu"},
    ).json()["data"]
    cat = authed_client.post(
        f"/api/v1/menus/{menu['id']}/categories",
        headers=headers_a,
        json={"name": "Seafood"},
    ).json()["data"]
    prod = authed_client.post(
        f"/api/v1/categories/{cat['id']}/products",
        headers=headers_a,
        json={"name": "Grilled Prawns", "slug": "grilled-prawns", "base_price_minor": 48000},
    ).json()["data"]

    attach_res = authed_client.post(
        f"/api/v1/products/{prod['id']}/media",
        headers=headers_a,
        json={
            "media_asset_id": pub_file["id"],
            "media_role": "primary",
            "alt_text": "Garlic prawns",
        },
    )
    assert attach_res.status_code == 201
    media_id = attach_res.json()["data"]["id"]

    fetched = authed_client.get(f"/api/v1/products/{prod['id']}", headers=headers_a).json()["data"]
    assert fetched["image_url"] == pub_file["content_url"]
    assert fetched["alt_text"] == "Garlic prawns"
    assert len(fetched["media"]) == 1

    # Cross-tenant org B cannot attach Org A file onto Org A product
    assert (
        authed_client.post(
            f"/api/v1/products/{prod['id']}/media",
            headers=headers_b,
            json={"media_asset_id": pub_file["id"], "media_role": "primary"},
        ).status_code
        == 404
    )

    preview_res = authed_client.post(f"/api/v1/menus/{menu['id']}/preview", headers=headers_a)
    assert preview_res.status_code == 200
    assert (
        preview_res.json()["data"]["categories"][0]["products"][0]["image_url"]
        == pub_file["content_url"]
    )

    assert (
        authed_client.post(f"/api/v1/menus/{menu['id']}/activate", headers=headers_a).status_code
        == 200
    )
    pub_menu = authed_client.post(f"/api/v1/menus/{menu['id']}/publish", headers=headers_a)
    assert pub_menu.status_code == 200
    public_menus = authed_client.get(f"/api/v1/public/restaurants/{rest_slug_a}/menus").json()[
        "data"
    ]
    assert (
        public_menus[0]["snapshot"]["categories"][0]["products"][0]["image_url"]
        == pub_file["content_url"]
    )

    dup_prod = authed_client.post(
        f"/api/v1/products/{prod['id']}/duplicate", headers=headers_a, json={}
    ).json()["data"]
    assert dup_prod["image_url"] == pub_file["content_url"]

    assert (
        authed_client.delete(
            f"/api/v1/products/{prod['id']}/media/{media_id}",
            headers=headers_a,
        ).status_code
        == 200
    )
    after_del = authed_client.get(f"/api/v1/products/{prod['id']}", headers=headers_a).json()[
        "data"
    ]
    assert after_del["image_url"] is None

    # Deleting an image file purges cached display/thumb variants post-commit
    from menu_it.core.config import get_settings
    from menu_it.platform.files.infrastructure.local_storage import LocalFileStorage

    storage = LocalFileStorage(root=get_settings().file_storage_root)
    assert any(
        p.name.startswith(f"{pub_file['id']}_") for p in (storage.root / ".variants").glob("*")
    )
    del_file_res = authed_client.delete(f"/api/v1/files/{pub_file['id']}", headers=headers_a)
    assert del_file_res.status_code == 200
    assert not any(
        p.name.startswith(f"{pub_file['id']}_") for p in (storage.root / ".variants").glob("*")
    )
