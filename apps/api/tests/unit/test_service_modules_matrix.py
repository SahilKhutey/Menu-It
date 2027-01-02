"""Unit module test matrix for Entitlement, BusinessContext, and SubscriptionBilling services."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.settings import OrganizationSettings
from menu_it.database.models.user import User, UserStatus
from menu_it.domain.base.errors import BusinessRuleViolationError, EntityNotFoundError
from menu_it.services.billing import SubscriptionBillingService
from menu_it.services.business_context_service import (
    BusinessContextError,
    BusinessContextService,
)
from menu_it.services.entitlement_service import (
    AccountSuspendedError,
    EntitlementLimitExceededError,
    EntitlementService,
)


async def _make_user(db: AsyncSession, email: str) -> User:
    user = User(
        email=email,
        normalized_email=email.strip().casefold(),
        display_name="Module Test User",
        email_verified=True,
        status=UserStatus.ACTIVE,
    )
    db.add(user)
    await db.flush()
    return user


async def _make_org(
    db: AsyncSession,
    name: str,
    slug: str,
    status: OrganizationStatus = OrganizationStatus.ACTIVE,
) -> Organization:
    org = Organization(name=name, slug=slug, status=status)
    db.add(org)
    await db.flush()
    return org


@pytest.mark.unit
@pytest.mark.asyncio
async def test_entitlement_service_enforces_status_and_plan_limits(
    db_session: AsyncSession,
) -> None:
    svc = EntitlementService(db_session)

    # Missing organization fails closed
    with pytest.raises(AccountSuspendedError):
        await svc.check(organization_id=uuid.uuid4(), entitlement="restaurants.create")

    suspended_org = await _make_org(
        db_session, "Suspended Co", f"susp-{uuid.uuid4().hex[:6]}", OrganizationStatus.SUSPENDED
    )
    with pytest.raises(AccountSuspendedError):
        await svc.check(organization_id=suspended_org.id, entitlement="restaurants.create")

    org = await _make_org(db_session, "Quota Group", f"quota-{uuid.uuid4().hex[:6]}")
    db_session.add(
        OrganizationSettings(
            organization_id=org.id,
            settings_payload={
                "entitlements": {
                    "max_restaurants": 1,
                    "max_branches_per_restaurant": 1,
                    "max_active_staff": 1,
                }
            },
        )
    )
    await db_session.flush()

    assert await svc.check(organization_id=org.id, entitlement="restaurants.create") is True

    # Archived restaurants do not consume entitlement slots
    archived_rest = Restaurant(
        organization_id=org.id,
        name="Old Bistro",
        slug=f"old-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ARCHIVED,
    )
    active_rest = Restaurant(
        organization_id=org.id,
        name="Active Bistro",
        slug=f"act-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add_all([archived_rest, active_rest])
    await db_session.flush()

    with pytest.raises(EntitlementLimitExceededError, match="Restaurant limit"):
        await svc.check(organization_id=org.id, entitlement="restaurants.create")

    # Branch limits exclude archived branches
    db_session.add_all(
        [
            Branch(
                organization_id=org.id,
                restaurant_id=active_rest.id,
                name="Old Branch",
                slug="old-branch",
                status=BranchStatus.ARCHIVED,
            ),
            Branch(
                organization_id=org.id,
                restaurant_id=active_rest.id,
                name="Main Branch",
                slug="main-branch",
                status=BranchStatus.ACTIVE,
            ),
        ]
    )
    await db_session.flush()

    with pytest.raises(EntitlementLimitExceededError, match="Branch limit"):
        await svc.check(
            organization_id=org.id,
            entitlement="branches.create",
            restaurant_id=active_rest.id,
        )

    # Staff limit counts only ACTIVE memberships
    u1 = await _make_user(db_session, f"u1-{uuid.uuid4().hex[:6]}@menuit.dev")
    u2 = await _make_user(db_session, f"u2-{uuid.uuid4().hex[:6]}@menuit.dev")
    db_session.add_all(
        [
            OrganizationMembership(
                organization_id=org.id,
                user_id=u1.id,
                role=OrganizationRole.OWNER,
                status=MembershipStatus.ACTIVE,
            ),
            OrganizationMembership(
                organization_id=org.id,
                user_id=u2.id,
                role=OrganizationRole.STAFF,
                status=MembershipStatus.REVOKED,
            ),
        ]
    )
    await db_session.flush()

    with pytest.raises(EntitlementLimitExceededError, match="Active staff limit"):
        await svc.check(organization_id=org.id, entitlement="staff.invite")


@pytest.mark.unit
@pytest.mark.asyncio
async def test_business_context_service_filters_inactive_and_hydrates_scope(
    db_session: AsyncSession,
) -> None:
    svc = BusinessContextService(db_session)
    user = await _make_user(db_session, f"ctx-{uuid.uuid4().hex[:6]}@menuit.dev")
    active_org = await _make_org(db_session, "Active Org", f"active-{uuid.uuid4().hex[:6]}")
    suspended_org = await _make_org(
        db_session, "Suspended Org", f"susp-{uuid.uuid4().hex[:6]}", OrganizationStatus.SUSPENDED
    )
    revoked_org = await _make_org(db_session, "Revoked Org", f"rev-{uuid.uuid4().hex[:6]}")
    unjoined_org = await _make_org(db_session, "Other Org", f"other-{uuid.uuid4().hex[:6]}")

    db_session.add_all(
        [
            OrganizationMembership(
                organization_id=active_org.id,
                user_id=user.id,
                role=OrganizationRole.ADMIN,
                status=MembershipStatus.ACTIVE,
            ),
            OrganizationMembership(
                organization_id=suspended_org.id,
                user_id=user.id,
                role=OrganizationRole.OWNER,
                status=MembershipStatus.ACTIVE,
            ),
            OrganizationMembership(
                organization_id=revoked_org.id,
                user_id=user.id,
                role=OrganizationRole.STAFF,
                status=MembershipStatus.REVOKED,
            ),
        ]
    )
    rest = Restaurant(
        organization_id=active_org.id,
        name="Flagship Kitchen",
        slug=f"flagship-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    archived_rest = Restaurant(
        organization_id=active_org.id,
        name="Closed Kitchen",
        slug=f"closed-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ARCHIVED,
    )
    db_session.add_all([rest, archived_rest])
    await db_session.flush()

    db_session.add_all(
        [
            Branch(
                organization_id=active_org.id,
                restaurant_id=rest.id,
                name="Downtown",
                slug="downtown",
                status=BranchStatus.ACTIVE,
            ),
            Branch(
                organization_id=active_org.id,
                restaurant_id=rest.id,
                name="Legacy Kiosk",
                slug="legacy",
                status=BranchStatus.ARCHIVED,
            ),
        ]
    )
    await db_session.flush()

    orgs = await svc.list_user_organizations(user.id)
    assert [o["id"] for o in orgs] == [str(active_org.id)]
    assert orgs[0]["role"] == "admin"

    ctx = await svc.switch_active_organization(user_id=user.id, organization_id=active_org.id)
    assert ctx["active_organization"]["id"] == str(active_org.id)
    assert [r["name"] for r in ctx["available_restaurants"]] == ["Flagship Kitchen"]
    assert [b["slug"] for b in ctx["available_branches"]] == ["downtown"]

    for blocked in (suspended_org.id, revoked_org.id, unjoined_org.id):
        with pytest.raises(BusinessContextError):
            await svc.switch_active_organization(user_id=user.id, organization_id=blocked)


@pytest.mark.unit
@pytest.mark.asyncio
async def test_subscription_billing_lifecycle_and_entitlement_sync(
    db_session: AsyncSession,
) -> None:
    svc = SubscriptionBillingService(db_session)
    org = await _make_org(db_session, "Billing Co", f"bill-{uuid.uuid4().hex[:6]}")
    other_org = await _make_org(db_session, "Other Co", f"other-bill-{uuid.uuid4().hex[:6]}")

    plans = await svc.list_plans()
    assert [p.plan_code for p in plans] == ["FREE", "STARTER", "GROWTH"]

    with pytest.raises(EntityNotFoundError):
        await svc.subscribe(organization_id=org.id, plan_code="NONEXISTENT")

    # FREE plan activates immediately and syncs entitlements
    free_sub = await svc.subscribe(organization_id=org.id, plan_code="free")
    assert free_sub.status == "ACTIVE"
    settings_res = await db_session.execute(
        select(OrganizationSettings).where(OrganizationSettings.organization_id == org.id)
    )
    assert settings_res.scalar_one().settings_payload["entitlements"]["max_restaurants"] == 1

    # Paid plan awaits invoice settlement before raising entitlements
    starter_sub = await svc.subscribe(organization_id=org.id, plan_code="STARTER")
    assert starter_sub.status == "PENDING_PAYMENT"
    invoices = await svc.list_invoices(org.id)
    issued = next(inv for inv in invoices if inv.subscription_id == starter_sub.id)
    assert issued.status == "ISSUED"
    settings_res = await db_session.execute(
        select(OrganizationSettings).where(OrganizationSettings.organization_id == org.id)
    )
    assert settings_res.scalar_one().settings_payload["entitlements"]["max_restaurants"] == 1

    # Tenant isolation enforced on invoice settlement
    with pytest.raises(EntityNotFoundError):
        await svc.settle_invoice(issued.id, organization_id=other_org.id)

    settled = await svc.settle_invoice(issued.id, organization_id=org.id)
    assert settled.status == "PAID"
    # Repeat settlement is idempotent
    settled_again = await svc.settle_invoice(issued.id, organization_id=org.id)
    assert settled_again.status == "PAID"

    settings_res = await db_session.execute(
        select(OrganizationSettings).where(OrganizationSettings.organization_id == org.id)
    )
    assert settings_res.scalar_one().settings_payload["entitlements"]["max_restaurants"] == 2

    outbox_res = await db_session.execute(
        select(EventOutboxModel).where(EventOutboxModel.organization_id == org.id)
    )
    event_types = [e.event_type for e in outbox_res.scalars().all()]
    assert "subscription.activated" in event_types
    assert "subscription.invoice_issued" in event_types

    cancelled = await svc.cancel_subscription(org.id)
    assert cancelled.status == "CANCELLED"
    assert cancelled.cancel_at_period_end is True
    with pytest.raises(BusinessRuleViolationError, match="already cancelled"):
        await svc.cancel_subscription(org.id)
