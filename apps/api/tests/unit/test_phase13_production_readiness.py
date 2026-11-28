"""Phase 13 Cross-Phase Production Readiness & E2E Integration Tests."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.menu import Menu, MenuCategory, MenuProduct
from menu_it.database.models.organization import (
    Organization,
    OrganizationStatus,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.services.analytics_admin import (
    AnalyticsAdminError,
    IntegrationAndWebhookService,
    RestaurantAnalyticsService,
)
from menu_it.services.customer_experience import LoyaltyService, ReviewService
from menu_it.services.kitchen import (
    KitchenLifecycleService,
    KitchenQueueService,
    KitchenStationService,
)
from menu_it.services.ordering import CartService, CheckoutService, OrderLifecycleService
from menu_it.services.payments import PaymentService


@pytest.mark.asyncio
async def test_phase13_end_to_end_order_payment_kitchen_loyalty_analytics(
    db_session: AsyncSession,
) -> None:
    """Verify cross-phase workflow: Catalog -> Order -> Payment -> Kitchen -> Loyalty -> BI."""
    org = Organization(
        id=uuid.uuid4(),
        name="Org13",
        slug=f"org13-{uuid.uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()
    rest = Restaurant(
        id=uuid.uuid4(),
        organization_id=org.id,
        name="Prod Bistro",
        slug=f"prodbistro-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()
    branch = Branch(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Main Branch",
        slug="main-branch",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
    user = User(
        id=uuid.uuid4(),
        email=f"e2e-{uuid.uuid4().hex[:6]}@example.com",
        normalized_email=f"e2e-{uuid.uuid4().hex[:6]}@example.com",
        display_name="E2E Customer",
        email_verified=True,
        status=UserStatus.ACTIVE,
    )
    db_session.add(user)
    menu = Menu(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        name="All Day",
        slug="all-day",
        status="ACTIVE",
    )
    db_session.add(menu)
    await db_session.flush()
    cat = MenuCategory(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        menu_id=menu.id,
        name="Mains",
    )
    db_session.add(cat)
    await db_session.flush()
    prod = MenuProduct(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        category_id=cat.id,
        name="Paneer Tikka",
        slug="paneer-tikka",
        base_price_minor=30000,
        currency_code="INR",
        status="ACTIVE",
        manual_availability="AVAILABLE",
    )
    db_session.add(prod)
    await db_session.commit()

    cart_svc = CartService(db_session)
    cart, _ = await cart_svc.create_cart(
        branch_id=branch.id,
        customer_id=user.id,
    )
    await cart_svc.add_item(cart_id=cart.id, product_id=prod.id, quantity=2, customer_id=user.id)

    checkout_svc = CheckoutService(db_session)
    order_res = await checkout_svc.submit_order(
        cart_id=cart.id,
        order_type="TAKEAWAY",
        customer_id=user.id,
        idempotency_key="p13-e2e-ord-1",
    )
    order_dup = await checkout_svc.submit_order(
        cart_id=cart.id,
        order_type="TAKEAWAY",
        customer_id=user.id,
        idempotency_key="p13-e2e-ord-1",
    )
    assert order_res["order_id"] == order_dup["order_id"]
    order_id = uuid.UUID(order_res["order_id"])

    from menu_it.database.models.ordering import Order

    order = await db_session.get(Order, order_id)
    assert order is not None

    pay_svc = PaymentService(db_session)
    pay_res = await pay_svc.initiate_payment(
        order_id=order.id,
        method_category="CASH",
        provider_name="CASH",
        idempotency_key="p13-pay-1",
        customer_id=user.id,
    )
    assert pay_res["order_id"] == str(order.id)

    order_lc = OrderLifecycleService(db_session)
    await order_lc.transition_order(
        organization_id=org.id, order_id=order.id, target_status="ACCEPTED", actor_id=user.id
    )

    st_svc = KitchenStationService(db_session)
    await st_svc.create_station(
        organization_id=org.id,
        branch_id=branch.id,
        code="GRILL",
        name="Grill",
        is_default=True,
    )
    kq_svc = KitchenQueueService(db_session)
    ticket = await kq_svc.ingest_accepted_order(
        organization_id=org.id,
        order_id=order.id,
    )
    kl_svc = KitchenLifecycleService(db_session)
    await kl_svc.transition_ticket(
        organization_id=org.id, ticket_id=ticket.id, target_status="acknowledged", actor_id=user.id
    )
    await kl_svc.transition_ticket(
        organization_id=org.id, ticket_id=ticket.id, target_status="in_progress", actor_id=user.id
    )
    await kl_svc.transition_ticket(
        organization_id=org.id, ticket_id=ticket.id, target_status="ready", actor_id=user.id
    )
    await order_lc.transition_order(
        organization_id=org.id, order_id=order.id, target_status="COMPLETED", actor_id=user.id
    )

    loy_svc = LoyaltyService(db_session)
    tx = await loy_svc.record_points(
        organization_id=org.id,
        restaurant_id=rest.id,
        user_id=user.id,
        transaction_type="EARN",
        points_delta=600,
        description="Completed E2E order",
        order_id=order.id,
        idempotency_key=f"earn-{order.id}",
    )
    assert tx.balance_after == 600

    rev = await ReviewService(db_session).submit_review(
        user_id=user.id, restaurant_id=rest.id, order_id=order.id, rating=5, comment="Awesome!"
    )
    assert rev.is_verified_purchase is True

    bi = RestaurantAnalyticsService(db_session)
    overview = await bi.get_overview(organization_id=org.id)
    assert overview["currencies"]["INR"]["completed_orders"] == 1
    assert overview["currencies"]["INR"]["gross_order_value_minor"] == order.grand_total_minor

    # Cross-tenant isolation: unauthorized branch rejected
    with pytest.raises(AnalyticsAdminError):
        await bi.get_overview(organization_id=org.id, branch_ids=[uuid.uuid4()])

    # Export with sanitized output
    export = await IntegrationAndWebhookService(db_session).create_sales_export(
        organization_id=org.id, requested_by=user.id
    )
    assert export.row_count >= 1
