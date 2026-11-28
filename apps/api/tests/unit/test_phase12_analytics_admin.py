"""Unit tests for Phase 12 Analytics, Platform Admin, Integrations, Webhooks, Exports & Audit."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.analytics_admin import IntegrationProvider
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.ordering import Order
from menu_it.database.models.organization import (
    Organization,
    OrganizationStatus,
)
from menu_it.database.models.payments import PaymentIntent, Refund
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.user import User, UserStatus
from menu_it.services.analytics_admin import (
    AnalyticsAdminError,
    IntegrationAndWebhookService,
    PlatformAdminService,
    RestaurantAnalyticsService,
    create_webhook_signature,
    redact_sensitive_dict,
    sanitize_csv_cell,
    validate_webhook_target_url,
    verify_webhook_signature,
)


async def _seed_org(db_session: AsyncSession) -> tuple[Organization, Restaurant, Branch, User]:
    org = Organization(
        id=uuid.uuid4(),
        name="Org12",
        slug=f"org12-{uuid.uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add(org)
    await db_session.flush()
    rest = Restaurant(
        id=uuid.uuid4(),
        organization_id=org.id,
        name="Rest12",
        slug=f"rest12-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()
    branch = Branch(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Branch A",
        slug="branch-a",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
    user = User(
        id=uuid.uuid4(),
        email=f"admin12-{uuid.uuid4().hex[:6]}@example.com",
        normalized_email=f"admin12-{uuid.uuid4().hex[:6]}@example.com",
        display_name="Admin 12",
        email_verified=True,
        status=UserStatus.ACTIVE,
    )
    db_session.add(user)
    await db_session.commit()
    return org, rest, branch, user


@pytest.mark.asyncio
async def test_phase12_multi_currency_sales_and_branch_scope(db_session: AsyncSession) -> None:
    org, rest, branch, user = await _seed_org(db_session)
    o_inr = Order(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number="ORD-INR-1",
        customer_id=user.id,
        order_type="DINE_IN",
        order_status="COMPLETED",
        payment_status="PAID",
        fulfillment_status="COMPLETED",
        currency_code="INR",
        grand_total_minor=50000,
        discount_minor=5000,
    )
    o_usd = Order(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number="ORD-USD-1",
        customer_id=user.id,
        order_type="TAKEAWAY",
        order_status="COMPLETED",
        payment_status="PAID",
        fulfillment_status="COMPLETED",
        currency_code="USD",
        grand_total_minor=2500,
    )
    db_session.add_all([o_inr, o_usd])
    await db_session.flush()
    pi = PaymentIntent(
        id=uuid.uuid4(),
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_id=o_inr.id,
        provider="CASH",
        amount_minor=50000,
        currency_code="INR",
        status="SUCCEEDED",
    )
    db_session.add(pi)
    await db_session.flush()
    ref = Refund(
        id=uuid.uuid4(),
        organization_id=org.id,
        branch_id=branch.id,
        payment_intent_id=pi.id,
        amount_minor=10000,
        currency_code="INR",
        status="SUCCEEDED",
        reason="Partial refund",
        requested_by=user.id,
    )
    db_session.add(ref)
    await db_session.commit()

    bi = RestaurantAnalyticsService(db_session)
    overview = await bi.get_overview(organization_id=org.id)
    assert "INR" in overview["currencies"] and "USD" in overview["currencies"]
    assert overview["currencies"]["INR"]["net_sales_minor"] == 35000
    assert overview["currencies"]["USD"]["net_sales_minor"] == 2500

    with pytest.raises(AnalyticsAdminError) as exc:
        await bi.get_overview(organization_id=org.id, branch_ids=[uuid.uuid4()])
    assert exc.value.code == "BRANCH_ACCESS_DENIED"


def test_phase12_webhook_ssrf_hmac_and_csv_sanitization() -> None:
    with pytest.raises(AnalyticsAdminError):
        validate_webhook_target_url("http://example.com/hook")
    with pytest.raises(AnalyticsAdminError):
        validate_webhook_target_url("https://127.0.0.1/hook")
    with pytest.raises(AnalyticsAdminError):
        validate_webhook_target_url("https://localhost/hook")

    assert validate_webhook_target_url("https://hooks.partner.example/menu-it") == (
        "https://hooks.partner.example/menu-it"
    )

    secret = b"whsec_test_123"
    body = b'{"id":"evt_1","type":"order.completed"}'
    ts, sig = create_webhook_signature(secret, body, timestamp=1700000000)
    assert verify_webhook_signature(secret, body, ts, sig, now_ts=1700000100) is True
    assert verify_webhook_signature(secret, body, ts, "v1=bad", now_ts=1700000100) is False
    assert verify_webhook_signature(secret, body, ts, sig, now_ts=1700001000) is False

    assert sanitize_csv_cell("=CMD|'/C calc'!A0") == "'=CMD|'/C calc'!A0"
    assert sanitize_csv_cell("+1+1") == "'+1+1"
    assert sanitize_csv_cell("ORD-001") == "ORD-001"
    redacted = redact_sensitive_dict({"api_key": "sk_live_123", "reason": "audit"})
    assert redacted["api_key"] == "[REDACTED]"
    assert redacted["reason"] == "audit"


@pytest.mark.asyncio
async def test_phase12_integrations_exports_and_platform_admin(db_session: AsyncSession) -> None:
    org, _, _, user = await _seed_org(db_session)
    provider = IntegrationProvider(
        id=uuid.uuid4(),
        provider_key="zoho_books",
        name="Zoho Books",
        category="ACCOUNTING",
        adapter_key="sandbox_accounting",
        status="ACTIVE",
    )
    db_session.add(provider)
    await db_session.commit()

    iw_svc = IntegrationAndWebhookService(db_session)
    conn = await iw_svc.connect_integration(
        organization_id=org.id,
        provider_key="zoho_books",
        connection_name="Main Accounting",
        credentials={"api_key": "secret_key_val"},
    )
    assert conn.connection_status == "CONNECTED"
    job1 = await iw_svc.sync_integration(
        organization_id=org.id,
        integration_id=conn.id,
        operation="SYNC_ORDERS",
        idempotency_key="sync-key-1",
    )
    job2 = await iw_svc.sync_integration(
        organization_id=org.id,
        integration_id=conn.id,
        operation="SYNC_ORDERS",
        idempotency_key="sync-key-1",
    )
    assert job1.id == job2.id

    export_job = await iw_svc.create_sales_export(organization_id=org.id, requested_by=user.id)
    assert export_job.status == "COMPLETED"
    assert "Order Number" in (export_job.content_text or "")

    admin_svc = PlatformAdminService(db_session)
    suspended = await admin_svc.suspend_or_reactivate_tenant(
        organization_id=org.id,
        target_status=OrganizationStatus.SUSPENDED,
        reason="Policy review",
        actor_user_id=user.id,
    )
    assert suspended.status == OrganizationStatus.SUSPENDED

    now = datetime.now(UTC)
    u1 = await admin_svc.record_usage(
        organization_id=org.id,
        metric_key="API_REQUESTS",
        usage_value=150,
        period_start=now - timedelta(hours=1),
        period_end=now,
        source="gateway",
        dedup_key="usage-dedup-1",
    )
    u2 = await admin_svc.record_usage(
        organization_id=org.id,
        metric_key="API_REQUESTS",
        usage_value=150,
        period_start=now - timedelta(hours=1),
        period_end=now,
        source="gateway",
        dedup_key="usage-dedup-1",
    )
    assert u1.id == u2.id
