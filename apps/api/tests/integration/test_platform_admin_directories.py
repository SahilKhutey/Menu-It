"""Integration tests for Platform Admin tenant, restaurant, and branch directories."""

from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authentication.tokens import create_access_token
from menu_it.core.config import get_settings
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.platform import (
    PlatformMembership,
    PlatformMembershipStatus,
    PlatformRole,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.sessions.service import SessionService


@pytest.mark.asyncio
async def test_platform_admin_directories_and_authorization(
    authed_client,
    db_session: AsyncSession,
) -> None:
    settings = get_settings()
    org = Organization(
        name=f"Admin Org {uuid4().hex[:6]}",
        slug=f"adm-org-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()

    rest = Restaurant(
        organization_id=org.id,
        name="Admin Bistro",
        slug=f"adm-bistro-{uuid4().hex[:6]}",
        cuisine_type="Modern Indian",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()

    branch = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Admin Flagship Branch",
        slug=f"adm-branch-{uuid4().hex[:6]}",
        city="Pune",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)

    regular_email = f"regular-{uuid4().hex[:6]}@menuit.dev"
    regular_user = User(
        email=regular_email,
        normalized_email=regular_email,
        display_name="Regular User",
        status=UserStatus.ACTIVE,
        email_verified=True,
    )
    admin_email = f"platform-admin-{uuid4().hex[:6]}@menuit.dev"
    admin_user = User(
        email=admin_email,
        normalized_email=admin_email,
        display_name="Platform Admin",
        status=UserStatus.ACTIVE,
        email_verified=True,
    )
    db_session.add_all([regular_user, admin_user])
    await db_session.flush()

    db_session.add(
        PlatformMembership(
            user_id=admin_user.id,
            role=PlatformRole.PLATFORM_ADMIN,
            status=PlatformMembershipStatus.ACTIVE,
        )
    )

    sess_svc = SessionService(db_session)
    reg_sess, _ = await sess_svc.create_session(user_id=regular_user.id)
    adm_sess, _ = await sess_svc.create_session(user_id=admin_user.id)
    await db_session.commit()

    reg_token = create_access_token(
        user_id=regular_user.id,
        session_id=reg_sess.id,
        signing_key=settings.auth_secret_key,
        algorithm=settings.auth_jwt_algorithm,
        issuer=settings.auth_issuer,
        audience=settings.auth_audience,
        ttl_seconds=900,
    )
    adm_token = create_access_token(
        user_id=admin_user.id,
        session_id=adm_sess.id,
        signing_key=settings.auth_secret_key,
        algorithm=settings.auth_jwt_algorithm,
        issuer=settings.auth_issuer,
        audience=settings.auth_audience,
        ttl_seconds=900,
    )

    # Non-platform-admin denied cleanly
    for path in (
        "/api/v1/platform-admin/tenants",
        "/api/v1/platform-admin/restaurants",
        "/api/v1/platform-admin/branches",
    ):
        denied = authed_client.get(path, headers={"Authorization": f"Bearer {reg_token}"})
        assert denied.status_code == 403

    # Platform admin sees tenants, restaurants, and branches
    adm_headers = {"Authorization": f"Bearer {adm_token}"}
    tenants_res = authed_client.get("/api/v1/platform-admin/tenants", headers=adm_headers)
    assert tenants_res.status_code == 200
    assert any(row["id"] == str(org.id) for row in tenants_res.json()["data"])

    rests_res = authed_client.get("/api/v1/platform-admin/restaurants", headers=adm_headers)
    assert rests_res.status_code == 200
    assert any(
        row["id"] == str(rest.id) and row["cuisine_type"] == "Modern Indian"
        for row in rests_res.json()["data"]
    )

    branches_res = authed_client.get("/api/v1/platform-admin/branches", headers=adm_headers)
    assert branches_res.status_code == 200
    assert any(
        row["id"] == str(branch.id) and row["city"] == "Pune" for row in branches_res.json()["data"]
    )
