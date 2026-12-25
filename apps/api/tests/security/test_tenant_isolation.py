"""Multi-tenant isolation UAT security tests (P13-12-07)."""

from __future__ import annotations

from types import SimpleNamespace
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus


@pytest.fixture(autouse=True)
def _enable_test_header_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "menu_it.auth.dependencies.get_settings",
        lambda: SimpleNamespace(app_env="test"),
    )


@pytest.mark.asyncio
async def test_tenant_a_cannot_access_tenant_b_organization_or_restaurant(
    authed_client: TestClient,
    db_session: AsyncSession,
) -> None:
    """Verify Tenant A user receives 403/404 when requesting Tenant B resources."""
    user_a = User(
        id=uuid4(),
        email=f"tenant-a-{uuid4().hex[:6]}@example.com",
        normalized_email=f"tenant-a-{uuid4().hex[:6]}@example.com",
        display_name="Tenant A Owner",
        status=UserStatus.ACTIVE,
        email_verified=True,
    )
    org_a = Organization(
        name="Tenant A Org",
        slug=f"tenant-a-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    org_b = Organization(
        name="Tenant B Org",
        slug=f"tenant-b-{uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add_all([user_a, org_a, org_b])
    await db_session.flush()

    db_session.add(
        OrganizationMembership(
            organization_id=org_a.id,
            user_id=user_a.id,
            role=OrganizationRole.OWNER,
            status=MembershipStatus.ACTIVE,
        )
    )
    rest_b = Restaurant(
        organization_id=org_b.id,
        name="Tenant B Kitchen",
        slug=f"tenant-b-kitchen-{uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest_b)
    await db_session.commit()

    org_resp = authed_client.get(
        f"/api/v1/organizations/{org_b.id}/current",
        headers={"X-User-ID": str(user_a.id)},
    )
    assert org_resp.status_code in (403, 404)

    rest_resp = authed_client.get(
        f"/api/v1/restaurants/{rest_b.id}",
        headers={
            "X-User-ID": str(user_a.id),
            "X-Organization-ID": str(org_a.id),
        },
    )
    assert rest_resp.status_code in (403, 404)
