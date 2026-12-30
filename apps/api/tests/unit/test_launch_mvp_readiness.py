"""Launch MVP readiness tests for Razorpay Payment Links, webhooks, refunds, and bulk QRs."""

from __future__ import annotations

import hashlib
import hmac
import json
import uuid
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.ordering import Order
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.payments import PaymentIntent, PaymentTransaction, Refund
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.table_operations import DiningTable, RestaurantFloor
from menu_it.domain.base.errors import BusinessRuleViolationError, EntityNotFoundError
from menu_it.domain.payments.providers import CreatePaymentRequest, ProviderRefundResult
from menu_it.infrastructure.payments.razorpay_live import RazorpayLiveAdapter
from menu_it.services.payments import RefundService, WebhookService
from menu_it.services.publishing import PublishingService, _build_public_payment_options


def _sign_body(raw_body: bytes, secret: str) -> str:
    return hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()


@pytest.mark.asyncio
async def test_razorpay_live_adapter_creates_payment_link_with_https_callback() -> None:
    adapter = RazorpayLiveAdapter(
        key_id="rzp_live_key",
        key_secret="rzp_live_secret",
        webhook_secret="whsec_test_1234567890",
    )
    mock_resp = MagicMock()
    mock_resp.raise_for_status.return_value = None
    mock_resp.json.return_value = {
        "id": "plink_abc123",
        "short_url": "https://rzp.io/i/abc123",
        "status": "created",
    }
    mock_client = AsyncMock()
    mock_client.post.return_value = mock_resp
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = None

    with patch(
        "menu_it.infrastructure.payments.razorpay_live.httpx.AsyncClient",
        return_value=mock_client,
    ):
        result = await adapter.create_payment(
            CreatePaymentRequest(
                internal_payment_id="00000000-0000-0000-0000-000000000001",
                order_id="00000000-0000-0000-0000-000000000002",
                amount_minor=45000,
                currency="INR",
                description="Order ORD-101",
                return_url="https://menu.example.com/orders/123?token=xyz",
            )
        )

    assert result.provider_payment_id == "plink_abc123"
    assert result.provider_order_id == "plink_abc123"
    assert result.checkout_url == "https://rzp.io/i/abc123"
    posted_url = mock_client.post.await_args.args[0]
    posted_json = mock_client.post.await_args.kwargs["json"]
    assert posted_url.endswith("/payment_links")
    assert posted_json["callback_url"] == "https://menu.example.com/orders/123?token=xyz"
    assert posted_json["callback_method"] == "get"
    assert posted_json["notes"]["internal_payment_id"] == "00000000-0000-0000-0000-000000000001"


@pytest.mark.asyncio
async def test_razorpay_live_adapter_omits_http_callback_and_fetches_payment_link() -> None:
    adapter = RazorpayLiveAdapter(
        key_id="rzp_live_key",
        key_secret="rzp_live_secret",
        webhook_secret="whsec_test_1234567890",
    )
    create_resp = MagicMock()
    create_resp.raise_for_status.return_value = None
    create_resp.json.return_value = {
        "id": "plink_xyz",
        "short_url": "https://rzp.io/i/xyz",
    }
    fetch_resp = MagicMock()
    fetch_resp.raise_for_status.return_value = None
    fetch_resp.json.return_value = {
        "id": "plink_xyz",
        "status": "paid",
        "short_url": "https://rzp.io/i/xyz",
        "payments": [
            {"payment_id": "pay_failed_1", "status": "failed"},
            {"payment_id": "pay_ok_2", "status": "captured"},
        ],
    }
    mock_client = AsyncMock()
    mock_client.post.return_value = create_resp
    mock_client.get.return_value = fetch_resp
    mock_client.__aenter__.return_value = mock_client
    mock_client.__aexit__.return_value = None

    with patch(
        "menu_it.infrastructure.payments.razorpay_live.httpx.AsyncClient",
        return_value=mock_client,
    ):
        await adapter.create_payment(
            CreatePaymentRequest(
                internal_payment_id="00000000-0000-0000-0000-000000000001",
                order_id="00000000-0000-0000-0000-000000000002",
                amount_minor=12000,
                currency="INR",
                description="Local Order",
                return_url="http://localhost:3000/orders/123",
            )
        )
        fetched = await adapter.fetch_payment("plink_xyz")

    assert "callback_url" not in mock_client.post.await_args.kwargs["json"]
    assert fetched.status == "succeeded"
    assert fetched.provider_payment_id == "pay_ok_2"
    assert fetched.provider_order_id == "plink_xyz"


def test_public_payment_options_reflect_runtime_mode_without_secrets() -> None:
    disabled = SimpleNamespace(
        payments_enabled=True,
        payment_gateway_mode="disabled",
        razorpay_key_id=None,
        razorpay_key_secret=None,
    )
    with patch("menu_it.services.publishing.settings", disabled):
        opts = _build_public_payment_options()
    assert opts == {
        "cash_enabled": True,
        "online_payments_enabled": False,
        "payment_gateway_mode": "disabled",
        "online_provider": None,
    }

    live_missing_keys = SimpleNamespace(
        payments_enabled=True,
        payment_gateway_mode="live",
        razorpay_key_id="rzp_live_only",
        razorpay_key_secret=None,
    )
    with patch("menu_it.services.publishing.settings", live_missing_keys):
        assert _build_public_payment_options()["online_payments_enabled"] is False

    live_ready = SimpleNamespace(
        payments_enabled=True,
        payment_gateway_mode="live",
        razorpay_key_id="rzp_live_key",
        razorpay_key_secret="super_secret",
    )
    with patch("menu_it.services.publishing.settings", live_ready):
        live_opts = _build_public_payment_options()
    assert live_opts["online_payments_enabled"] is True
    assert live_opts["payment_gateway_mode"] == "live"
    assert "super_secret" not in json.dumps(live_opts)
    assert "rzp_live_key" not in json.dumps(live_opts)


@pytest.mark.asyncio
async def test_webhook_parses_native_razorpay_events_and_handles_invalid_ids(db_session) -> None:
    org = Organization(name="Rzp Org", slug=f"rzp-{uuid.uuid4().hex[:6]}")
    db_session.add(org)
    await db_session.flush()
    rest = Restaurant(
        organization_id=org.id,
        name="Rzp Rest",
        slug=f"rzp-rest-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()
    branch = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Main",
        slug="main",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
    await db_session.flush()

    order = Order(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number=f"ORD-{uuid.uuid4().hex[:6]}",
        order_type="TAKEAWAY",
        order_status="SUBMITTED",
        payment_status="PENDING",
        currency_code="INR",
        subtotal_minor=50000,
        tax_minor=2500,
        discount_minor=0,
        grand_total_minor=52500,
        tracking_token_hash="tokhash",
    )
    db_session.add(order)
    await db_session.flush()

    intent = PaymentIntent(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_id=order.id,
        provider="razorpay",
        method_category="ONLINE",
        amount_minor=52500,
        currency_code="INR",
        provider_order_id="plink_match_1",
        status="pending",
    )
    db_session.add(intent)
    await db_session.flush()

    secret = "test_rzp_webhook_secret_123456"
    fake_settings = SimpleNamespace(
        app_env="test",
        payment_gateway_mode="sandbox",
        payment_webhook_secret=secret,
        razorpay_key_id=None,
        razorpay_key_secret=None,
    )
    svc = WebhookService(db_session)

    with patch("menu_it.services.payments.settings", fake_settings):
        # 1. Invalid JSON body raises BusinessRuleViolationError instead of 500
        bad_json = b"{not-json"
        with pytest.raises(BusinessRuleViolationError):
            await svc.handle_webhook(
                provider_name="razorpay",
                raw_body=bad_json,
                headers={"x-razorpay-signature": _sign_body(bad_json, secret)},
            )

        # 2. Malformed internal UUID is quarantined cleanly instead of ValueError 500
        bad_uuid_body = json.dumps(
            {
                "event_id": "evt_bad_uuid",
                "event_type": "payment.succeeded",
                "payment_id": "not-a-uuid",
            }
        ).encode("utf-8")
        res_bad = await svc.handle_webhook(
            provider_name="razorpay",
            raw_body=bad_uuid_body,
            headers={"x-razorpay-signature": _sign_body(bad_uuid_body, secret)},
        )
        assert res_bad == {"received": True, "quarantined": True}

        # 3. Native Razorpay payment.captured webhook matched by provider_order_id
        captured_body = json.dumps(
            {
                "event": "payment.captured",
                "payload": {
                    "payment": {
                        "entity": {
                            "id": "pay_live_777",
                            "amount": 52500,
                            "currency": "INR",
                            "notes": {},
                        }
                    },
                    "payment_link": {
                        "entity": {
                            "id": "plink_match_1",
                        }
                    },
                },
            }
        ).encode("utf-8")
        res_ok = await svc.handle_webhook(
            provider_name="razorpay",
            raw_body=captured_body,
            headers={
                "x-razorpay-signature": _sign_body(captured_body, secret),
                "x-razorpay-event-id": "evt_rzp_cap_1",
            },
        )
        assert res_ok == {"received": True, "processed": True}

        # 4. Subsequent payment_link.paid event for the same intent is idempotent
        link_paid_body = json.dumps(
            {
                "event": "payment_link.paid",
                "payload": {
                    "payment_link": {
                        "entity": {
                            "id": "plink_match_1",
                            "reference_id": str(intent.id),
                            "amount_paid": 52500,
                            "currency": "INR",
                        }
                    }
                },
            }
        ).encode("utf-8")
        res_repeat = await svc.handle_webhook(
            provider_name="razorpay",
            raw_body=link_paid_body,
            headers={
                "x-razorpay-signature": _sign_body(link_paid_body, secret),
                "x-razorpay-event-id": "evt_rzp_link_2",
            },
        )
        assert res_repeat == {"received": True, "already_succeeded": True}

    await db_session.refresh(intent)
    await db_session.refresh(order)
    assert intent.status == "succeeded"
    assert order.payment_status == "PAID"


@pytest.mark.asyncio
async def test_refund_approval_uses_captured_provider_transaction_id(db_session) -> None:
    org = Organization(name="Ref Org", slug=f"ref-{uuid.uuid4().hex[:6]}")
    db_session.add(org)
    await db_session.flush()
    rest = Restaurant(
        organization_id=org.id,
        name="Ref Rest",
        slug=f"ref-rest-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest)
    await db_session.flush()
    branch = Branch(
        organization_id=org.id,
        restaurant_id=rest.id,
        name="Main",
        slug="main",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch)
    await db_session.flush()
    order = Order(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_number=f"ORD-{uuid.uuid4().hex[:6]}",
        order_type="TAKEAWAY",
        order_status="ACCEPTED",
        payment_status="PAID",
        currency_code="INR",
        subtotal_minor=10000,
        tax_minor=0,
        discount_minor=0,
        grand_total_minor=10000,
        tracking_token_hash="tokref",
    )
    db_session.add(order)
    await db_session.flush()
    intent = PaymentIntent(
        organization_id=org.id,
        restaurant_id=rest.id,
        branch_id=branch.id,
        order_id=order.id,
        provider="razorpay",
        method_category="ONLINE",
        amount_minor=10000,
        captured_amount_minor=10000,
        currency_code="INR",
        provider_order_id="plink_old",
        status="succeeded",
    )
    db_session.add(intent)
    await db_session.flush()
    db_session.add(
        PaymentTransaction(
            organization_id=org.id,
            branch_id=branch.id,
            payment_intent_id=intent.id,
            provider="razorpay",
            provider_transaction_id="pay_real_capture_999",
            transaction_type="CAPTURE",
            amount_minor=10000,
            currency_code="INR",
            status="succeeded",
        )
    )
    refund = Refund(
        organization_id=org.id,
        branch_id=branch.id,
        payment_intent_id=intent.id,
        amount_minor=10000,
        currency_code="INR",
        reason="Item unavailable",
        reason_code="OUT_OF_STOCK",
        status="requested",
        requested_by=uuid.uuid4(),
    )
    db_session.add(refund)
    await db_session.flush()

    fake_provider = AsyncMock()
    fake_provider.create_refund.return_value = ProviderRefundResult(
        provider_refund_id="rfnd_999",
        status="succeeded",
    )
    with patch("menu_it.services.payments.get_payment_provider", return_value=fake_provider):
        await RefundService(db_session).approve_refund(
            organization_id=org.id,
            refund_id=refund.id,
            approver_id=uuid.uuid4(),
        )

    assert fake_provider.create_refund.await_args.args[0] == "pay_real_capture_999"


@pytest.mark.asyncio
async def test_bulk_create_qr_codes_range_floor_tables_and_tenant_isolation(db_session) -> None:
    actor_id = uuid.uuid4()
    org_a = Organization(
        name="QR Org A",
        slug=f"qr-a-{uuid.uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    org_b = Organization(
        name="QR Org B",
        slug=f"qr-b-{uuid.uuid4().hex[:6]}",
        status=OrganizationStatus.ACTIVE,
    )
    db_session.add_all([org_a, org_b])
    await db_session.flush()

    rest_a = Restaurant(
        organization_id=org_a.id,
        name="Bistro A",
        slug=f"bistro-a-{uuid.uuid4().hex[:6]}",
        status=RestaurantStatus.ACTIVE,
    )
    db_session.add(rest_a)
    await db_session.flush()

    branch_a = Branch(
        organization_id=org_a.id,
        restaurant_id=rest_a.id,
        name="Main Dining",
        slug="main-dining",
        status=BranchStatus.ACTIVE,
    )
    db_session.add(branch_a)
    await db_session.flush()

    floor = RestaurantFloor(
        organization_id=org_a.id,
        restaurant_id=rest_a.id,
        branch_id=branch_a.id,
        name="Ground Floor",
        floor_number=1,
    )
    db_session.add(floor)
    await db_session.flush()

    db_session.add_all(
        [
            DiningTable(
                organization_id=org_a.id,
                restaurant_id=rest_a.id,
                branch_id=branch_a.id,
                floor_id=floor.id,
                table_code="T-01",
                display_name="Window 1",
                is_active=True,
            ),
            DiningTable(
                organization_id=org_a.id,
                restaurant_id=rest_a.id,
                branch_id=branch_a.id,
                floor_id=floor.id,
                table_code="T-04",
                display_name="Corner Booth",
                is_active=True,
            ),
            DiningTable(
                organization_id=org_a.id,
                restaurant_id=rest_a.id,
                branch_id=branch_a.id,
                floor_id=floor.id,
                table_code="T-99",
                display_name="Storage Table",
                is_active=False,
            ),
        ]
    )
    await db_session.flush()

    svc = PublishingService(db_session)

    # Range creation generates T-01..T-03
    res_range = await svc.bulk_create_qr_codes(
        organization_id=org_a.id,
        restaurant_id=rest_a.id,
        actor_user_id=actor_id,
        mode="range",
        branch_id=branch_a.id,
        prefix="T-",
        start_number=1,
        end_number=3,
        pad_width=2,
    )
    assert [qr.table_number for qr in res_range["created"]] == ["T-01", "T-02", "T-03"]
    assert res_range["skipped"] == []

    # Floor table import skips existing T-01 and inactive T-99, creates T-04
    res_tables = await svc.bulk_create_qr_codes(
        organization_id=org_a.id,
        restaurant_id=rest_a.id,
        actor_user_id=actor_id,
        mode="floor_tables",
        branch_id=branch_a.id,
    )
    assert [qr.table_number for qr in res_tables["created"]] == ["T-04"]
    assert res_tables["created"][0].label == "Corner Booth (T-04)"
    assert res_tables["skipped"] == ["T-01"]

    # Range > 50 rejected cleanly
    with pytest.raises(BusinessRuleViolationError):
        await svc.bulk_create_qr_codes(
            organization_id=org_a.id,
            restaurant_id=rest_a.id,
            actor_user_id=actor_id,
            mode="range",
            start_number=1,
            end_number=60,
        )

    # Cross-tenant org cannot bulk-generate QRs for Restaurant A
    with pytest.raises(EntityNotFoundError):
        await svc.bulk_create_qr_codes(
            organization_id=org_b.id,
            restaurant_id=rest_a.id,
            actor_user_id=actor_id,
            mode="range",
            start_number=1,
            end_number=2,
        )
