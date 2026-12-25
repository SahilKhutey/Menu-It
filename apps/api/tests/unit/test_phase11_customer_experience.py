"""Unit tests for Phase 11 Customer Experience & Engagement."""

from __future__ import annotations

import hashlib
import uuid

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.customer_experience import RatingAggregate
from menu_it.database.models.ordering import Order
from menu_it.database.models.organization import (
    Organization,
    OrganizationStatus,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.services.customer_experience import (
    CustomerExperienceError,
    CustomerOrderEngagementService,
    CustomerProfileService,
    LoyaltyService,
    PromotionService,
    ReviewService,
    SupportService,
)


async def _seed_context(db_session: AsyncSession) -> tuple[User, Organization, Restaurant, Branch]:
    org = Organization(
        id=uuid.uuid4(),
        name="Org11",
        slug=f"org11-{uuid.uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()
    rest = Restaurant(
        id=uuid.uuid4(),
        organization_id=org.id,
        name="Bistro 11",
        slug=f"bistro11-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()
    branch = Branch(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Main",
        slug="main",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
    user = User(
        id=uuid.uuid4(),
        email=f"cust-{uuid.uuid4().hex[:6]}@example.com",
        normalized_email=f"cust-{uuid.uuid4().hex[:6]}@example.com",
        display_name="Priya",
        email_verified=True,
        status=UserStatus.ACTIVE,
    )
    db_session.add(user)
    await db_session.commit()
    return user, org, rest, branch


@pytest.mark.asyncio
async def test_phase11_profile_consent_and_guest_claim(db_session: AsyncSession) -> None:
    user, org, rest, branch = await _seed_context(db_session)
    prof_svc = CustomerProfileService(db_session)
    profile = await prof_svc.update_profile(
        user.id,
        {"preferred_channel": "TAKEAWAY", "dietary_preferences": ["VEG"], "first_name": "Priya"},
    )
    assert profile["preferred_channel"] == "TAKEAWAY"
    assert profile["dietary_preferences"] == ["VEG"]

    consent = await prof_svc.upsert_consent(
        user_id=user.id, consent_type="MARKETING_EMAIL", granted=True, organization_id=org.id
    )
    assert consent.granted is True

    raw_token = "track-secret-123"
    order = Order(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number="ORD-P11-001",
        tracking_token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        order_type="TAKEAWAY",
        order_status="COMPLETED",
        payment_status="PAID",
        fulfillment_status="COMPLETED",
        currency_code="INR",
        grand_total_minor=50000,
    )
    db_session.add(order)
    await db_session.commit()

    eng_svc = CustomerOrderEngagementService(db_session)
    claimed = await eng_svc.claim_guest_order(user_id=user.id, tracking_token=raw_token)
    assert claimed.customer_id == user.id


@pytest.mark.asyncio
async def test_phase11_reviews_loyalty_promotions_and_support(db_session: AsyncSession) -> None:
    user, org, rest, branch = await _seed_context(db_session)
    order = Order(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number="ORD-P11-002",
        customer_id=user.id,
        order_type="DINE_IN",
        order_status="COMPLETED",
        payment_status="PAID",
        fulfillment_status="COMPLETED",
        currency_code="INR",
        grand_total_minor=120000,
    )
    db_session.add(order)
    await db_session.commit()

    rev_svc = ReviewService(db_session)
    review = await rev_svc.submit_review(
        user_id=user.id,
        restaurant_id=rest.id,
        order_id=order.id,
        rating=5,
        title="Great dosa",
        comment="Crispy and hot",
    )
    assert review.is_verified_purchase is True

    agg = (
        await db_session.execute(
            select(RatingAggregate).where(
                RatingAggregate.target_type == "RESTAURANT",
                RatingAggregate.target_id == rest.id,
            )
        )
    ).scalar_one()
    assert agg.review_count == 1
    assert float(agg.average_rating) == 5.0

    loy_svc = LoyaltyService(db_session)
    tx1 = await loy_svc.record_points(
        organization_id=org.id,
        restaurant_id=rest.id,
        user_id=user.id,
        transaction_type="EARN",
        points_delta=600,
        description="Order earn",
        idempotency_key="earn-ord-002",
    )
    tx_dup = await loy_svc.record_points(
        organization_id=org.id,
        restaurant_id=rest.id,
        user_id=user.id,
        transaction_type="EARN",
        points_delta=600,
        description="Order earn",
        idempotency_key="earn-ord-002",
    )
    assert tx1.id == tx_dup.id
    assert tx1.balance_after == 600

    with pytest.raises(CustomerExperienceError):
        await loy_svc.record_points(
            organization_id=org.id,
            restaurant_id=rest.id,
            user_id=user.id,
            transaction_type="REDEEM",
            points_delta=-999,
            description="Too many points",
        )

    promo_svc = PromotionService(db_session)
    await promo_svc.create_promotion(
        organization_id=org.id,
        restaurant_id=rest.id,
        data={
            "code": "SAVE20",
            "title": "20% Off",
            "discount_type": "PERCENTAGE",
            "discount_value": 2000,
            "max_discount_minor": 15000,
            "min_order_minor": 20000,
        },
    )
    validated = await promo_svc.validate_promotion(
        restaurant_id=rest.id,
        code="save20",
        order_subtotal_minor=100000,
        order_channel="DINE_IN",
        user_id=user.id,
    )
    assert validated["discount_minor"] == 15000

    sup_svc = SupportService(db_session)
    ticket = await sup_svc.create_ticket(
        user_id=user.id,
        restaurant_id=rest.id,
        subject="Missing chutney",
        body="Please check order ORD-P11-002",
        order_id=order.id,
    )
    assert ticket.status == "OPEN"
    resolved = await sup_svc.update_ticket_status(
        organization_id=org.id,
        ticket_id=ticket.id,
        status="RESOLVED",
        actor_user_id=user.id,
    )
    assert resolved.status == "RESOLVED"
    assert resolved.resolved_at is not None
