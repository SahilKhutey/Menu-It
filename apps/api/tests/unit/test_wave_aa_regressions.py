"""Regression tests for critical auth, RLS, webhook, and analytics fixes."""

from __future__ import annotations

import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from menu_it.auth.dependencies import get_optional_principal
from menu_it.database.models.analytics_admin import WebhookEndpoint
from menu_it.database.models.branch import Branch
from menu_it.database.models.ordering import Order
from menu_it.database.models.organization import Organization
from menu_it.database.models.payments import PaymentIntent, Refund
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.tenant_scope import set_database_tenant_context
from menu_it.services.analytics_admin import (
    AnalyticsAdminError,
    IntegrationAndWebhookService,
    RestaurantAnalyticsService,
    _resolve_and_check_public_host,
)
from menu_it.tenancy.context import TenantContext


@pytest.mark.asyncio
async def test_x_user_id_rejected_outside_test_env() -> None:
    """X-User-ID fallback header must never authenticate callers in production or development."""
    fake_settings = SimpleNamespace(app_env="production")
    with patch("menu_it.auth.dependencies.get_settings", return_value=fake_settings):
        result = await get_optional_principal(
            credentials=None,
            session=None,
            x_user_id=str(uuid.uuid4()),
        )
    assert result is None


@pytest.mark.asyncio
async def test_set_database_tenant_context_executes_on_postgres_dialect() -> None:
    """Ensure transaction-local app.current_organization_id is set for PostgreSQL sessions."""
    org_id = uuid.uuid4()
    ctx = TenantContext(
        user_id=uuid.uuid4(),
        organization_id=org_id,
        organization_role=MagicMock(),
    )
    mock_session = AsyncMock()
    mock_session.bind = SimpleNamespace(dialect=SimpleNamespace(name="postgresql"))
    await set_database_tenant_context(mock_session, ctx)
    mock_session.execute.assert_awaited_once()
    call_args = mock_session.execute.await_args
    assert "app.current_organization_id" in str(call_args.args[0])
    assert call_args.args[1] == {"organization_id": str(org_id)}


def test_ssrf_dns_guard_blocks_private_resolved_ip() -> None:
    """DNS resolution pointing to loopback/private IPs must be rejected."""
    with (
        patch(
            "menu_it.services.analytics_admin.socket.getaddrinfo",
            return_value=[(2, 1, 6, "", ("169.254.169.254", 443))],
        ),
        pytest.raises(AnalyticsAdminError) as exc_info,
    ):
        _resolve_and_check_public_host("https://metadata.evil.example/hook")
    assert exc_info.value.code == "SSRF_BLOCKED"


@pytest.mark.asyncio
async def test_webhook_delivery_persists_event_id_and_response_fields(db_session) -> None:
    """WebhookDelivery creation must populate event_id, response_code, and response_summary."""
    org = Organization(name="WH Org", slug=f"wh-org-{uuid.uuid4().hex[:6]}")
    db_session.add(org)
    await db_session.flush()

    ep = WebhookEndpoint(
        organization_id=org.id,
        name="Test Hook",
        target_url="https://hooks.partner.example/menu-it",
        signing_secret_reference="whsec_test",
        status="ACTIVE",
    )
    db_session.add(ep)
    await db_session.flush()

    mock_resp = SimpleNamespace(status_code=502, text="Bad Gateway")
    mock_client = AsyncMock()
    mock_client.post.return_value = mock_resp
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = None

    svc = IntegrationAndWebhookService(db_session)
    with (
        patch(
            "menu_it.services.analytics_admin.resolve_and_validate_webhook_target_url",
            return_value="https://hooks.partner.example/menu-it",
        ),
        patch("menu_it.services.analytics_admin.httpx.AsyncClient", return_value=mock_client),
    ):
        delivery = await svc.dispatch_webhook_event(
            organization_id=org.id,
            endpoint=ep,
            event_type="order.completed",
            payload={"order_id": "ord_1"},
        )

    assert delivery.event_id is not None
    assert delivery.status == "FAILED"
    assert delivery.response_code == 502
    assert delivery.response_summary is not None and "502" in delivery.response_summary


@pytest.mark.asyncio
async def test_analytics_overview_branch_filter_and_net_sales_no_double_discount(
    db_session,
) -> None:
    """get_overview must filter Refund by branch_id and not subtract discounts twice."""
    org = Organization(name="BI Org", slug=f"bi-org-{uuid.uuid4().hex[:6]}")
    db_session.add(org)
    await db_session.flush()
    rest = Restaurant(
        organization_id=org.id,
        name="BI Rest",
        slug=f"bi-rest-{uuid.uuid4().hex[:6]}",
    )
    db_session.add(rest)
    await db_session.flush()
    branch = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Main Branch",
        branch_code=f"B{uuid.uuid4().hex[:5].upper()}",
        slug=f"main-{uuid.uuid4().hex[:6]}",
    )
    db_session.add(branch)
    await db_session.flush()

    order = Order(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number=f"ORD-{uuid.uuid4().hex[:6].upper()}",
        order_type="TAKEAWAY",
        order_status="COMPLETED",
        payment_status="CAPTURED",
        fulfillment_status="COMPLETED",
        currency_code="INR",
        subtotal_minor=10000,
        discount_minor=2000,
        tax_minor=0,
        grand_total_minor=8000,
    )
    db_session.add(order)
    await db_session.flush()

    intent = PaymentIntent(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_id=order.id,
        amount_minor=8000,
        currency_code="INR",
        provider="RAZORPAY",
        status="SUCCEEDED",
    )
    db_session.add(intent)
    await db_session.flush()

    refund = Refund(
        organization_id=org.id,
        branch_id=branch.id,
        payment_intent_id=intent.id,
        amount_minor=1000,
        currency_code="INR",
        reason="Item unavailable",
        status="SUCCEEDED",
        requested_by=uuid.uuid4(),
    )
    db_session.add(refund)
    await db_session.commit()

    overview = await RestaurantAnalyticsService(db_session).get_overview(
        organization_id=org.id, branch_ids=[branch.id]
    )
    inr = overview["currencies"]["INR"]
    assert inr["gross_order_value_minor"] == 8000
    assert inr["discount_minor"] == 2000
    assert inr["refunded_minor"] == 1000
    assert inr["net_sales_minor"] == 7000
