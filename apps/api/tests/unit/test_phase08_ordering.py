"""Phase 08 Ordering & Cart Management unit tests."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from menu_it.domain.base.errors import ConcurrencyConflictError, EntityNotFoundError
from menu_it.domain.ordering.rules import (
    OrderStatus,
    OrderTransitionError,
    compute_line_pricing_minor,
    compute_order_totals_minor,
    compute_request_fingerprint,
    hash_token,
    validate_order_transition,
)
from menu_it.services.ordering import CheckoutService, OrderLifecycleService


def test_order_lifecycle_transitions() -> None:
    assert validate_order_transition("SUBMITTED", "ACCEPTED")[1] == OrderStatus.ACCEPTED
    assert validate_order_transition("ACCEPTED", "PREPARING")[1] == OrderStatus.PREPARING
    assert validate_order_transition("PREPARING", "READY")[1] == OrderStatus.READY
    assert validate_order_transition("READY", "SERVED")[1] == OrderStatus.SERVED
    assert validate_order_transition("SERVED", "COMPLETED")[1] == OrderStatus.COMPLETED
    with pytest.raises(OrderTransitionError):
        validate_order_transition("COMPLETED", "CANCELLED")


def test_line_and_order_pricing_minor_units() -> None:
    # Base 19900 + variant adj 10000 + addon 4000 = 33900 * 2 = 67800, 5% tax = 3390
    line = compute_line_pricing_minor(
        base_price_minor=19900,
        quantity=2,
        variant_adjustment_minor=10000,
        addon_adjustments_minor=[4000],
        tax_rate_bps=500,
        price_display_mode="tax_exclusive",
    )
    assert line["final_unit_price_minor"] == 33900
    assert line["line_subtotal_minor"] == 67800
    assert line["tax_amount_minor"] == 3390
    assert line["line_total_minor"] == 71190

    totals = compute_order_totals_minor(
        line_subtotals_minor=[line["line_subtotal_minor"]],
        line_taxes_minor=[line["tax_amount_minor"]],
        discount_minor=5000,
        delivery_fee_minor=2500,
    )
    assert totals["subtotal_minor"] == 67800
    assert totals["discount_minor"] == 5000
    assert totals["tax_minor"] == 3390
    assert totals["delivery_fee_minor"] == 2500
    assert totals["grand_total_minor"] == 68690


def test_idempotency_fingerprint_and_token_hash() -> None:
    fp1 = compute_request_fingerprint({"b": 2, "a": 1})
    fp2 = compute_request_fingerprint({"a": 1, "b": 2})
    assert fp1 == fp2
    assert hash_token("secret-token") == hash_token("secret-token")
    assert hash_token("secret-token") != hash_token("other-token")


@pytest.mark.asyncio
async def test_checkout_idempotency_replay_and_conflict() -> None:
    cart_id = uuid4()
    branch_id = uuid4()
    guest_token = "guest-tok-123"
    cart = SimpleNamespace(
        id=cart_id,
        branch_id=branch_id,
        customer_id=None,
        guest_session_hash=hash_token(guest_token),
        cart_status="ACTIVE",
    )
    payload_fp = compute_request_fingerprint(
        {
            "cart_id": str(cart_id),
            "order_type": "TAKEAWAY",
            "table_id": None,
            "dining_session_id": None,
            "delivery_address": None,
        }
    )
    existing_idem = SimpleNamespace(
        request_fingerprint=payload_fp,
        status="COMPLETED",
        response_snapshot={"order_id": "ord-1", "order_number": "ORD-20261128-001"},
    )

    session = AsyncMock()
    session.get = AsyncMock(return_value=cart)
    idem_res = MagicMock()
    idem_res.scalar_one_or_none.return_value = existing_idem
    session.execute = AsyncMock(return_value=idem_res)

    svc = CheckoutService(session)
    # Same key + same payload -> returns cached snapshot
    replayed = await svc.submit_order(
        cart_id=cart_id,
        order_type="TAKEAWAY",
        idempotency_key="idem-1",
        guest_token=guest_token,
    )
    assert replayed["order_id"] == "ord-1"

    # Same key + different order_type -> 409 conflict
    with pytest.raises(ConcurrencyConflictError):
        await svc.submit_order(
            cart_id=cart_id,
            order_type="DELIVERY",
            idempotency_key="idem-1",
            guest_token=guest_token,
        )


@pytest.mark.asyncio
async def test_tracking_requires_valid_token_and_hides_internal_notes() -> None:
    order_id = uuid4()
    raw_token = "track-secret"
    order = SimpleNamespace(
        id=order_id,
        order_number="ORD-20261128-XYZ",
        order_type="TAKEAWAY",
        order_status="PREPARING",
        fulfillment_status="IN_PROGRESS",
        currency_code="INR",
        grand_total_minor=45000,
        customer_id=None,
        tracking_token_hash=hash_token(raw_token),
        internal_notes="VIP kitchen secret",
        submitted_at=datetime.now(UTC),
    )

    session = AsyncMock()
    session.get = AsyncMock(return_value=order)
    hist_res = MagicMock()
    hist_scalars = MagicMock()
    hist_scalars.all.return_value = [
        SimpleNamespace(new_status="SUBMITTED", created_at=datetime.now(UTC)),
        SimpleNamespace(new_status="PREPARING", created_at=datetime.now(UTC)),
    ]
    hist_res.scalars.return_value = hist_scalars
    session.execute = AsyncMock(return_value=hist_res)

    svc = OrderLifecycleService(session)
    with pytest.raises(EntityNotFoundError):
        await svc.get_tracking(order_id=order_id, tracking_token="wrong-token")

    tracking = await svc.get_tracking(order_id=order_id, tracking_token=raw_token)
    assert tracking["order_number"] == "ORD-20261128-XYZ"
    assert "internal_notes" not in tracking
    assert len(tracking["timeline"]) == 2
