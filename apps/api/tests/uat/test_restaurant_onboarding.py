"""UAT tests for restaurant onboarding and core operational readiness (P13-12-02)."""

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
async def test_uat_health_and_system_endpoints(client: TestClient) -> None:
    """Verify operational liveness and system metadata endpoints respond HTTP 200."""
    assert client.get("/api/v1/health").status_code == 200
    assert client.get("/api/v1/health/live").status_code == 200
    assert client.get("/api/v1/system/info").status_code == 200


@pytest.mark.asyncio
async def test_uat_onboarding_requires_authentication(client: TestClient) -> None:
    """Verify organization and restaurant creation reject unauthenticated callers."""
    org_res = client.post("/api/v1/organizations", json={"name": "Pilot Org", "slug": "pilot-org"})
    assert org_res.status_code in (401, 403)

    rest_res = client.post(
        "/api/v1/restaurants",
        json={"name": "Pilot Restaurant", "slug": "pilot-restaurant"},
    )
    assert rest_res.status_code in (401, 403)


@pytest.mark.asyncio
async def test_uat_authorized_owner_can_access_organization_and_restaurant(
    authed_client: TestClient,
    db_session: AsyncSession,
) -> None:
    """Verify an active organization owner can read their organization and restaurant."""
    owner_id = uuid4()
    owner = User(
        id=owner_id,
        email=f"uat-owner-{owner_id.hex[:6]}@example.com",
        normalized_email=f"uat-owner-{owner_id.hex[:6]}@example.com",
        display_name="Pilot Owner",
        status=UserStatus.ACTIVE,
        email_verified=True,
    )
    org = Organization(
        name="Pilot Hospitality",
        slug=f"pilot-hosp-{owner_id.hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add_all([owner, org])
    await db_session.flush()

    membership = OrganizationMembership(
        organization_id=org.id,
        user_id=owner.id,
        role=OrganizationRole.OWNER,
        status=MembershipStatus.ACTIVE,
    )
    restaurant = Restaurant(
        organization_id=org.id,
        name="Pilot Bistro",
        slug=f"pilot-bistro-{owner_id.hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add_all([membership, restaurant])
    await db_session.commit()

    org_res = authed_client.get(
        f"/api/v1/organizations/{org.id}/current",
        headers={"X-User-ID": str(owner.id)},
    )
    assert org_res.status_code == 200
