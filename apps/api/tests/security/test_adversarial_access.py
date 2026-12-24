"""Adversarial anonymous & cross-tenant access tests across active apps/api write routes.

Protects against the regressions flagged in legacy backend/ reviews:
1. Anonymous callers must never succeed (2xx) or crash (5xx) on non-public mutating routes.
2. An authenticated Tenant B owner/manager holding a real Bearer JWT must never be able to
   mutate, publish, roll back, delete, or read private assets belonging to Tenant A —
   even when spoofing ``X-Organization-ID``.
"""

from __future__ import annotations

import re
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authentication.tokens import create_access_token
from menu_it.core.config import get_settings
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.menu import Menu, MenuCategory, MenuProduct, MenuVersion
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.publishing import RestaurantQRCode
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.sessions.service import SessionService

# Intentionally public / unauthenticated / token-scoped / webhook-signature-verified write routes.
# Any NEW mutating route added to apps/api without auth will fail the anonymous sweep below
# unless explicitly reviewed and documented here.
_INTENTIONALLY_PUBLIC_WRITE_PATHS: frozenset[tuple[str, str]] = frozenset(
    {
        ("POST", "/api/v1/auth/register"),
        ("POST", "/api/v1/auth/login"),
        ("POST", "/api/v1/auth/refresh"),
        ("POST", "/api/v1/auth/logout"),
        ("POST", "/api/v1/auth/email/verify"),
        ("POST", "/api/v1/auth/email/resend"),
        ("POST", "/api/v1/auth/email/resend-verification"),
        ("POST", "/api/v1/auth/password/forgot"),
        ("POST", "/api/v1/auth/password/reset"),
        ("POST", "/api/v1/auth/invitations/accept"),
        ("POST", "/api/v1/organizations/invitations/{token}/accept"),
        ("POST", "/api/v1/invitations/{token}/accept"),
        # Guest cart/checkout routes enforce X-Guest-Token inside CartService/OrderingService
        ("POST", "/api/v1/carts"),
        ("POST", "/api/v1/carts/{cart_id}/items"),
        ("PATCH", "/api/v1/carts/{cart_id}/items/{item_id}"),
        ("DELETE", "/api/v1/carts/{cart_id}/items/{item_id}"),
        ("POST", "/api/v1/checkout/validate"),
        ("POST", "/api/v1/checkout/submit"),
        ("POST", "/api/v1/public/restaurants/{slug}/events"),
        ("POST", "/api/v1/public/restaurants/{slug}/orders"),
        ("POST", "/api/v1/public/orders"),
        ("POST", "/api/v1/public/tables/sessions"),
        ("POST", "/api/v1/public/tables/{table_token}/sessions"),
        ("POST", "/api/v1/public/table-sessions/{session_token}/items"),
        ("POST", "/api/v1/public/table-sessions/{session_token}/checkout"),
        ("POST", "/api/v1/public/reservations"),
        ("POST", "/api/v1/public/restaurants/{slug}/reservations"),
        # Payment routes verify owner/guest/tracking token via _authorize_order_payment_access
        ("POST", "/api/v1/orders/{order_id}/payments"),
        ("POST", "/api/v1/orders/{order_id}/payments/verify"),
        ("POST", "/api/v1/payments/{payment_id}/verify"),
        ("POST", "/api/v1/webhooks/payments/{provider}"),
        ("POST", "/api/v1/payments/webhooks/{provider}"),
        ("POST", "/api/v1/customer/support-tickets"),
    }
)

_WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}


def _materialize_path(path_template: str) -> str:
    return re.sub(r"\{[^}]+\}", str(uuid4()), path_template)


async def _provision_tenant_actor(
    db_session: AsyncSession,
    *,
    label: str,
    role: OrganizationRole = OrganizationRole.OWNER,
) -> dict[str, object]:
    settings = get_settings()
    suffix = uuid4().hex[:8]
    org = Organization(
        name=f"Org {label} {suffix}",
        slug=f"org-{label}-{suffix}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()

    email = f"{label}-{suffix}@menuit.dev"
    user = User(
        email=email,
        normalized_email=email,
        display_name=f"User {label}",
        status=UserStatus.ACTIVE,
        email_verified=True,
    )
    db_session.add(user)
    await db_session.flush()

    db_session.add(
        OrganizationMembership(
            organization_id=org.id,
            user_id=user.id,
            role=role,
            status=MembershipStatus.ACTIVE,
        )
    )

    rest = Restaurant(
        organization_id=org.id,
        name=f"Restaurant {label}",
        slug=f"rest-{label}-{suffix}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()

    branch = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name=f"Branch {label}",
        slug=f"branch-{label}-{suffix}",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
    await db_session.flush()

    menu = Menu(
        organization_id=org.id,
        restaurant_id=rest.id,
        name=f"Menu {label}",
        slug=f"menu-{label}-{suffix}",
        status="ACTIVE",
    )
    db_session.add(menu)
    await db_session.flush()

    version = MenuVersion(
        organization_id=org.id,
        restaurant_id=rest.id,
        menu_id=menu.id,
        version_number=1,
        status="PUBLISHED",
        content_hash="a" * 64,
        snapshot_json={"menu_name": menu.name, "categories": []},
        published_by=user.id,
    )
    db_session.add(version)
    await db_session.flush()
    menu.published_version_id = version.id

    category = MenuCategory(
        organization_id=org.id,
        restaurant_id=rest.id,
        menu_id=menu.id,
        name=f"Category {label}",
        display_order=0,
    )
    db_session.add(category)
    await db_session.flush()

    product = MenuProduct(
        organization_id=org.id,
        restaurant_id=rest.id,
        category_id=category.id,
        name=f"Dish {label}",
        slug=f"dish-{label}-{suffix}",
        base_price_minor=25000,
        currency_code="INR",
    )
    db_session.add(product)
    await db_session.flush()

    qr = RestaurantQRCode(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        code=f"qr-{label}-{suffix}",
        label=f"QR {label}",
        target_type="restaurant",
        target_url=f"/r/{rest.slug}",
        is_active=True,
    )
    db_session.add(qr)
    await db_session.commit()

    session_svc = SessionService(db_session)
    auth_session, _ = await session_svc.create_session(user_id=user.id)
    await db_session.commit()

    token = create_access_token(
        user_id=user.id,
        session_id=auth_session.id,
        signing_key=settings.auth_secret_key,
        algorithm=settings.auth_jwt_algorithm,
        key_id=settings.auth_key_id,
        issuer=settings.auth_issuer,
        audience=settings.auth_audience,
        ttl_seconds=900,
    )

    return {
        "org_id": org.id,
        "user_id": user.id,
        "restaurant_id": rest.id,
        "branch_id": branch.id,
        "menu_id": menu.id,
        "version_id": version.id,
        "category_id": category.id,
        "product_id": product.id,
        "qr_id": qr.id,
        "headers": {
            "Authorization": f"Bearer {token}",
            "X-Organization-ID": str(org.id),
        },
        "token": token,
    }


def test_every_non_public_write_route_rejects_anonymous_callers(
    authed_client: TestClient,
    app,
) -> None:
    """Every mutating /api/v1 route not explicitly public must return 401/403 anonymously."""
    checked = 0
    offenders: list[tuple[str, str, int, str]] = []

    prefix = get_settings().api_prefix.rstrip("/")
    schema = app.openapi()
    for path, path_item in sorted(schema.get("paths", {}).items()):
        if not path.startswith(f"{prefix}/"):
            continue
        for method_lower in sorted(path_item.keys()):
            method = method_lower.upper()
            if method not in _WRITE_METHODS:
                continue
            if (method, path) in _INTENTIONALLY_PUBLIC_WRITE_PATHS:
                continue
            if path.startswith(f"{prefix}/public/"):
                continue
            url = _materialize_path(path)
            resp = authed_client.request(method, url, json={})
            checked += 1
            if resp.status_code not in (401, 403):
                offenders.append((method, path, resp.status_code, resp.text[:160]))

    assert checked >= 100, f"Expected broad write-route coverage, only checked {checked} routes"
    assert not offenders, (
        "Anonymous callers reached non-public mutating routes without 401/403:\n"
        + "\n".join(f"  {m} {p} -> HTTP {s}: {body}" for m, p, s, body in offenders)
    )


@pytest.mark.asyncio
async def test_cross_tenant_write_isolation_with_real_jwt_and_spoofed_header(
    authed_client: TestClient,
    db_session: AsyncSession,
) -> None:
    """Tenant B owner/manager cannot mutate Tenant A menus, publishing, branding, or orgs."""
    tenant_a = await _provision_tenant_actor(
        db_session, label="victim", role=OrganizationRole.OWNER
    )
    tenant_b = await _provision_tenant_actor(
        db_session, label="attacker", role=OrganizationRole.MANAGER
    )

    attack_cases: list[tuple[str, str, dict[str, object] | None]] = [
        ("PATCH", f"/api/v1/menus/{tenant_a['menu_id']}", {"name": "Hijacked Menu"}),
        ("DELETE", f"/api/v1/menus/{tenant_a['menu_id']}", None),
        ("POST", f"/api/v1/menus/{tenant_a['menu_id']}/publish", {}),
        (
            "POST",
            f"/api/v1/menus/{tenant_a['menu_id']}/rollback",
            {"version_id": str(tenant_a["version_id"])},
        ),
        (
            "POST",
            f"/api/v1/menus/{tenant_a['menu_id']}/categories",
            {"name": "Injected Category"},
        ),
        ("PATCH", f"/api/v1/categories/{tenant_a['category_id']}", {"name": "Hijacked Cat"}),
        ("DELETE", f"/api/v1/categories/{tenant_a['category_id']}", None),
        ("PATCH", f"/api/v1/products/{tenant_a['product_id']}", {"base_price_minor": 1}),
        ("DELETE", f"/api/v1/products/{tenant_a['product_id']}", None),
        (
            "PATCH",
            f"/api/v1/products/{tenant_a['product_id']}/availability",
            {"manual_availability": "out_of_stock"},
        ),
        (
            "POST",
            f"/api/v1/restaurants/{tenant_a['restaurant_id']}/qr-codes",
            {"label": "Evil QR"},
        ),
        (
            "DELETE",
            f"/api/v1/restaurants/{tenant_a['restaurant_id']}/qr-codes/{tenant_a['qr_id']}",
            None,
        ),
        (
            "PATCH",
            f"/api/v1/restaurants/{tenant_a['restaurant_id']}/menu-appearance",
            {},
        ),
        (
            "POST",
            f"/api/v1/restaurants/{tenant_a['restaurant_id']}/branding/reset",
            {},
        ),
        (
            "PATCH",
            f"/api/v1/organizations/{tenant_a['org_id']}",
            {"name": "Hijacked Org"},
        ),
    ]

    token_b = str(tenant_b["token"])
    header_variants = [
        {"Authorization": f"Bearer {token_b}", "X-Organization-ID": str(tenant_b["org_id"])},
        {"Authorization": f"Bearer {token_b}", "X-Organization-ID": str(tenant_a["org_id"])},
    ]

    failures: list[str] = []
    for headers in header_variants:
        for method, path, body in attack_cases:
            resp = authed_client.request(method, path, headers=headers, json=body)
            if resp.status_code not in (403, 404):
                failures.append(
                    f"{method} {path} (X-Org={headers['X-Organization-ID']}) "
                    f"-> HTTP {resp.status_code}: {resp.text[:160]}"
                )

    assert not failures, "Cross-tenant attack succeeded or crashed:\n" + "\n".join(failures)
