"""Pure domain rules for Phase 09 Payments, Tax Engine, Refunds, Ledger & Subscriptions."""

from __future__ import annotations

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum


class PaymentIntentStatus(StrEnum):
    CREATED = "created"
    PENDING = "pending"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    CANCELLED = "cancelled"
    EXPIRED = "expired"
    PARTIALLY_REFUNDED = "partially_refunded"
    REFUNDED = "refunded"


class PaymentMethodCategory(StrEnum):
    UPI = "UPI"
    CARD = "CARD"
    NETBANKING = "NETBANKING"
    WALLET = "WALLET"
    CASH = "CASH"


class RefundStatus(StrEnum):
    REQUESTED = "requested"
    UNDER_REVIEW = "under_review"
    APPROVED = "approved"
    PROCESSING = "processing"
    SUCCEEDED = "succeeded"
    FAILED = "failed"
    REJECTED = "rejected"


class SubscriptionStatus(StrEnum):
    TRIALING = "TRIALING"
    ACTIVE = "ACTIVE"
    PAST_DUE = "PAST_DUE"
    SUSPENDED = "SUSPENDED"
    CANCELLED = "CANCELLED"
    EXPIRED = "EXPIRED"


class InvoiceType(StrEnum):
    ORDER_INVOICE = "ORDER_INVOICE"
    CREDIT_NOTE = "CREDIT_NOTE"
    SAAS_SUBSCRIPTION = "SAAS_SUBSCRIPTION"


class PaymentDomainError(ValueError):
    """Raised on payment, refund, tax, or ledger rule violations."""


_ALLOWED_PAYMENT_TRANSITIONS: dict[PaymentIntentStatus, set[PaymentIntentStatus]] = {
    PaymentIntentStatus.CREATED: {
        PaymentIntentStatus.PENDING,
        PaymentIntentStatus.SUCCEEDED,
        PaymentIntentStatus.FAILED,
        PaymentIntentStatus.CANCELLED,
        PaymentIntentStatus.EXPIRED,
    },
    PaymentIntentStatus.PENDING: {
        PaymentIntentStatus.SUCCEEDED,
        PaymentIntentStatus.FAILED,
        PaymentIntentStatus.CANCELLED,
        PaymentIntentStatus.EXPIRED,
    },
    PaymentIntentStatus.SUCCEEDED: {
        PaymentIntentStatus.PARTIALLY_REFUNDED,
        PaymentIntentStatus.REFUNDED,
    },
    PaymentIntentStatus.PARTIALLY_REFUNDED: {
        PaymentIntentStatus.PARTIALLY_REFUNDED,
        PaymentIntentStatus.REFUNDED,
    },
    PaymentIntentStatus.FAILED: {PaymentIntentStatus.PENDING},
    PaymentIntentStatus.CANCELLED: set(),
    PaymentIntentStatus.EXPIRED: set(),
    PaymentIntentStatus.REFUNDED: set(),
}


def validate_payment_transition(
    current: str,
    target: str,
) -> tuple[PaymentIntentStatus, PaymentIntentStatus]:
    try:
        curr_enum = PaymentIntentStatus(current)
        tgt_enum = PaymentIntentStatus(target)
    except ValueError as exc:
        raise PaymentDomainError(f"Unsupported payment status '{current}' -> '{target}'.") from exc

    if curr_enum == tgt_enum:
        return curr_enum, tgt_enum
    if tgt_enum not in _ALLOWED_PAYMENT_TRANSITIONS[curr_enum]:
        raise PaymentDomainError(
            f"Payment transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def verify_hmac_sha256_signature(
    *,
    raw_body: bytes,
    signature_header: str | None,
    secret: str,
) -> bool:
    """Constant-time HMAC-SHA256 webhook signature verification."""
    if not signature_header or not secret:
        return False
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    provided = signature_header.strip()
    if provided.startswith("sha256="):
        provided = provided.split("=", 1)[1]
    return hmac.compare_digest(expected, provided)


@dataclass(frozen=True)
class TaxCalculationResult:
    taxable_amount_minor: int
    tax_amount_minor: int
    total_amount_minor: int
    rate_basis_points: int


def calculate_tax_minor(
    *,
    amount_minor: int,
    rate_basis_points: int,
    inclusive: bool = False,
) -> TaxCalculationResult:
    """Deterministic integer basis-point tax calculation with half-up rounding."""
    if amount_minor < 0:
        raise PaymentDomainError("Taxable amount cannot be negative.")
    if rate_basis_points < 0:
        raise PaymentDomainError("Tax rate basis points cannot be negative.")
    if rate_basis_points == 0 or amount_minor == 0:
        return TaxCalculationResult(
            taxable_amount_minor=amount_minor,
            tax_amount_minor=0,
            total_amount_minor=amount_minor,
            rate_basis_points=rate_basis_points,
        )

    if inclusive:
        # tax = round(amount * rate / (10000 + rate))
        denom = 10_000 + rate_basis_points
        tax_minor = (amount_minor * rate_basis_points + (denom // 2)) // denom
        taxable = amount_minor - tax_minor
        return TaxCalculationResult(
            taxable_amount_minor=taxable,
            tax_amount_minor=tax_minor,
            total_amount_minor=amount_minor,
            rate_basis_points=rate_basis_points,
        )

    tax_minor = (amount_minor * rate_basis_points + 5_000) // 10_000
    return TaxCalculationResult(
        taxable_amount_minor=amount_minor,
        tax_amount_minor=tax_minor,
        total_amount_minor=amount_minor + tax_minor,
        rate_basis_points=rate_basis_points,
    )


def validate_ledger_balance(entries: list[dict[str, int | str]]) -> int:
    """Validate double-entry debit == credit invariant and return total minor volume."""
    if not entries:
        raise PaymentDomainError("Ledger transaction must contain at least two entries.")
    debit_total = 0
    credit_total = 0
    for entry in entries:
        debit = int(entry.get("debit_minor", 0))
        credit = int(entry.get("credit_minor", 0))
        if debit < 0 or credit < 0:
            raise PaymentDomainError("Ledger amounts cannot be negative.")
        if (debit > 0 and credit > 0) or (debit == 0 and credit == 0):
            raise PaymentDomainError(
                "Each ledger entry must have exactly one positive debit or credit."
            )
        debit_total += debit
        credit_total += credit
    if debit_total != credit_total or debit_total <= 0:
        raise PaymentDomainError(
            f"Unbalanced ledger transaction: debits={debit_total}, credits={credit_total}."
        )
    return debit_total


def compute_refundable_balance(captured_minor: int, already_refunded_minor: int) -> int:
    return max(0, captured_minor - already_refunded_minor)


def generate_financial_ref(prefix: str) -> str:
    date_str = datetime.now(UTC).strftime("%Y%m%d")
    return f"{prefix}-{date_str}-{secrets.token_hex(4).upper()}"
