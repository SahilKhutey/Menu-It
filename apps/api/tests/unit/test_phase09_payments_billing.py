"""Phase 09 Payments, Billing, Tax, Ledger & Webhook Security unit tests."""

from __future__ import annotations

import hashlib
import hmac
import json
from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from menu_it.core.config import settings
from menu_it.domain.base.errors import BusinessRuleViolationError
from menu_it.domain.payments.rules import (
    PaymentDomainError,
    PaymentIntentStatus,
    calculate_tax_minor,
    compute_refundable_balance,
    validate_ledger_balance,
    validate_payment_transition,
    verify_hmac_sha256_signature,
)
from menu_it.services.payments import RefundService, WebhookService


def test_payment_state_machine_transitions() -> None:
    assert validate_payment_transition("created", "pending")[1] == PaymentIntentStatus.PENDING
    assert validate_payment_transition("pending", "succeeded")[1] == PaymentIntentStatus.SUCCEEDED
    assert (
        validate_payment_transition("succeeded", "partially_refunded")[1]
        == PaymentIntentStatus.PARTIALLY_REFUNDED
    )
    with pytest.raises(PaymentDomainError):
        validate_payment_transition("succeeded", "failed")


def test_hmac_sha256_webhook_signature_verification() -> None:
    body = b'{"event_id":"evt_1","event_type":"payment.succeeded"}'
    secret = "test_secret_key"
    sig = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()

    assert verify_hmac_sha256_signature(raw_body=body, signature_header=sig, secret=secret) is True
    assert (
        verify_hmac_sha256_signature(raw_body=body, signature_header=f"sha256={sig}", secret=secret)
        is True
    )
    assert (
        verify_hmac_sha256_signature(raw_body=body + b" ", signature_header=sig, secret=secret)
        is False
    )
    assert verify_hmac_sha256_signature(raw_body=body, signature_header="", secret=secret) is False


def test_tax_engine_exclusive_and_inclusive() -> None:
    excl = calculate_tax_minor(amount_minor=100_000, rate_basis_points=1800, inclusive=False)
    assert excl.taxable_amount_minor == 100_000
    assert excl.tax_amount_minor == 18_000
    assert excl.total_amount_minor == 118_000

    incl = calculate_tax_minor(amount_minor=118_000, rate_basis_points=1800, inclusive=True)
    assert incl.taxable_amount_minor == 100_000
    assert incl.tax_amount_minor == 18_000
    assert incl.total_amount_minor == 118_000


def test_double_entry_ledger_balance_rules() -> None:
    vol = validate_ledger_balance(
        [
            {"account_code": "GATEWAY_CLEARING", "debit_minor": 11800, "credit_minor": 0},
            {"account_code": "SALES_REVENUE", "debit_minor": 0, "credit_minor": 10000},
            {"account_code": "TAX_PAYABLE", "debit_minor": 0, "credit_minor": 1800},
        ]
    )
    assert vol == 11800

    with pytest.raises(PaymentDomainError):
        validate_ledger_balance(
            [
                {"account_code": "GATEWAY_CLEARING", "debit_minor": 11800, "credit_minor": 0},
                {"account_code": "SALES_REVENUE", "debit_minor": 0, "credit_minor": 10000},
            ]
        )


def test_refundable_balance_helper() -> None:
    assert compute_refundable_balance(10000, 4000) == 6000
    assert compute_refundable_balance(10000, 12000) == 0


@pytest.mark.asyncio
async def test_webhook_rejects_forged_signature_and_quarantines_amount_mismatch() -> None:
    session = AsyncMock()
    session.add = MagicMock()
    session.flush = AsyncMock()

    svc = WebhookService(session)
    with pytest.raises(BusinessRuleViolationError):
        await svc.handle_webhook(
            provider_name="razorpay",
            raw_body=b'{"event_id":"e1","event_type":"payment.succeeded"}',
            headers={"x-razorpay-signature": "forged"},
        )

    pay_id = uuid4()
    payload = {
        "event_id": "evt_mismatch",
        "event_type": "payment.succeeded",
        "payment_id": str(pay_id),
        "amount_minor": 99999,
        "currency_code": "INR",
    }
    raw = json.dumps(payload).encode("utf-8")
    sig = hmac.new(settings.payment_webhook_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()

    dup_res = MagicMock()
    dup_res.scalar_one_or_none.return_value = None
    session.execute = AsyncMock(return_value=dup_res)
    session.get = AsyncMock(
        return_value=SimpleNamespace(
            id=pay_id,
            organization_id=uuid4(),
            amount_minor=50000,
            currency_code="INR",
            status="pending",
        )
    )

    res = await svc.handle_webhook(
        provider_name="razorpay",
        raw_body=raw,
        headers={"x-razorpay-signature": sig},
    )
    assert res["quarantined"] is True


@pytest.mark.asyncio
async def test_webhook_ignores_late_failure_after_success() -> None:
    pay_id = uuid4()
    payload = {
        "event_id": "evt_late_fail",
        "event_type": "payment.failed",
        "payment_id": str(pay_id),
        "amount_minor": 50000,
        "currency_code": "INR",
    }
    raw = json.dumps(payload).encode("utf-8")
    sig = hmac.new(settings.payment_webhook_secret.encode("utf-8"), raw, hashlib.sha256).hexdigest()

    session = AsyncMock()
    session.add = MagicMock()
    session.flush = AsyncMock()
    dup_res = MagicMock()
    dup_res.scalar_one_or_none.return_value = None
    session.execute = AsyncMock(return_value=dup_res)
    session.get = AsyncMock(
        return_value=SimpleNamespace(
            id=pay_id,
            organization_id=uuid4(),
            amount_minor=50000,
            currency_code="INR",
            status="succeeded",
        )
    )

    res = await WebhookService(session).handle_webhook(
        provider_name="razorpay",
        raw_body=raw,
        headers={"x-razorpay-signature": sig},
    )
    assert res["ignored_late_failure"] is True
    assert datetime.now(UTC) is not None


@pytest.mark.asyncio
async def test_refund_cannot_exceed_captured_amount() -> None:
    org_id = uuid4()
    pay_id = uuid4()
    intent = SimpleNamespace(
        id=pay_id,
        organization_id=org_id,
        branch_id=uuid4(),
        captured_amount_minor=50000,
        currency_code="INR",
        status="succeeded",
    )

    session = AsyncMock()
    intent_res = MagicMock()
    intent_res.scalar_one_or_none.return_value = intent
    sum_res = MagicMock()
    sum_res.scalar_one.return_value = 30000
    session.execute = AsyncMock(side_effect=[intent_res, sum_res])

    with pytest.raises(BusinessRuleViolationError):
        await RefundService(session).request_refund(
            organization_id=org_id,
            payment_intent_id=pay_id,
            amount_minor=25000,
            reason="Over-refund test",
            actor_id=uuid4(),
        )
