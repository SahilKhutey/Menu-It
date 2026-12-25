"""Pure domain rules, pricing aggregation, and state machines for Phase 08 Ordering."""

from __future__ import annotations

import hashlib
import json
import secrets
from datetime import UTC, datetime
from enum import StrEnum
from typing import Any

from menu_it.domain.menu_management.rules import calculate_item_price_minor


class CartStatus(StrEnum):
    ACTIVE = "ACTIVE"
    CHECKOUT = "CHECKOUT"
    CONVERTED = "CONVERTED"
    ABANDONED = "ABANDONED"
    EXPIRED = "EXPIRED"


class CustomizationType(StrEnum):
    VARIANT = "VARIANT"
    ADDON = "ADDON"


class OrderType(StrEnum):
    DINE_IN = "DINE_IN"
    TAKEAWAY = "TAKEAWAY"
    DELIVERY = "DELIVERY"


class OrderStatus(StrEnum):
    SUBMITTED = "SUBMITTED"
    ACCEPTED = "ACCEPTED"
    PREPARING = "PREPARING"
    READY = "READY"
    SERVED = "SERVED"
    DISPATCHED = "DISPATCHED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    REJECTED = "REJECTED"


class PaymentStatus(StrEnum):
    NOT_REQUIRED = "NOT_REQUIRED"
    PENDING = "PENDING"
    AUTHORIZED = "AUTHORIZED"
    PAID = "PAID"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"


class FulfillmentStatus(StrEnum):
    NOT_STARTED = "NOT_STARTED"
    IN_PROGRESS = "IN_PROGRESS"
    READY = "READY"
    HANDED_OVER = "HANDED_OVER"
    DELIVERED = "DELIVERED"


class OrderingDomainError(ValueError):
    """Raised when a cart, pricing, validation, or order invariant is violated."""


class OrderTransitionError(OrderingDomainError):
    """Raised on invalid order lifecycle transitions."""


_ALLOWED_ORDER_TRANSITIONS: dict[OrderStatus, set[OrderStatus]] = {
    OrderStatus.SUBMITTED: {
        OrderStatus.ACCEPTED,
        OrderStatus.REJECTED,
        OrderStatus.CANCELLED,
    },
    OrderStatus.ACCEPTED: {
        OrderStatus.PREPARING,
        OrderStatus.CANCELLED,
    },
    OrderStatus.PREPARING: {
        OrderStatus.READY,
        OrderStatus.CANCELLED,
    },
    OrderStatus.READY: {
        OrderStatus.SERVED,
        OrderStatus.DISPATCHED,
        OrderStatus.COMPLETED,
    },
    OrderStatus.SERVED: {OrderStatus.COMPLETED},
    OrderStatus.DISPATCHED: {OrderStatus.COMPLETED},
    OrderStatus.COMPLETED: set(),
    OrderStatus.CANCELLED: set(),
    OrderStatus.REJECTED: set(),
}


def validate_order_transition(
    current: str,
    target: str,
) -> tuple[OrderStatus, OrderStatus]:
    try:
        curr_enum = OrderStatus(current)
        tgt_enum = OrderStatus(target)
    except ValueError as exc:
        raise OrderTransitionError(f"Unsupported order status '{current}' -> '{target}'.") from exc

    if tgt_enum not in _ALLOWED_ORDER_TRANSITIONS[curr_enum]:
        raise OrderTransitionError(
            f"Order transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_opaque_token() -> str:
    return secrets.token_urlsafe(24)


def compute_request_fingerprint(payload: dict[str, Any]) -> str:
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def generate_order_number(branch_code: str | None = None) -> str:
    prefix = (branch_code or "ORD").strip().upper()[:8]
    date_part = datetime.now(UTC).strftime("%Y%m%d")
    suffix = secrets.token_hex(3).upper()
    return f"{prefix}-{date_part}-{suffix}"


def compute_line_pricing_minor(
    *,
    base_price_minor: int,
    quantity: int,
    explicit_variant_price_minor: int | None = None,
    variant_adjustment_minor: int = 0,
    addon_adjustments_minor: list[int] | None = None,
    tax_rate_bps: int = 0,
    price_display_mode: str = "tax_exclusive",
) -> dict[str, int]:
    """Reuse Phase 05 calculate_item_price_minor and scale safely by quantity."""
    if quantity <= 0:
        raise OrderingDomainError("Quantity must be greater than zero.")
    unit_calc = calculate_item_price_minor(
        base_price_minor=base_price_minor,
        explicit_variant_price_minor=explicit_variant_price_minor,
        variant_adjustment_minor=variant_adjustment_minor,
        addon_adjustments_minor=addon_adjustments_minor,
        tax_rate_bps=tax_rate_bps,
        price_display_mode=price_display_mode,
    )
    addon_total = sum(addon_adjustments_minor or [])
    unit_base = (
        explicit_variant_price_minor
        if explicit_variant_price_minor is not None
        else base_price_minor + variant_adjustment_minor
    )
    return {
        "base_unit_price_minor": base_price_minor,
        "customization_total_minor": max(0, unit_base - base_price_minor) + addon_total,
        "final_unit_price_minor": unit_base + addon_total,
        "line_subtotal_minor": unit_calc["subtotal_minor"] * quantity,
        "tax_amount_minor": unit_calc["tax_minor"] * quantity,
        "line_total_minor": unit_calc["total_minor"] * quantity,
    }


def compute_order_totals_minor(
    *,
    line_subtotals_minor: list[int],
    line_taxes_minor: list[int],
    discount_minor: int = 0,
    service_charge_minor: int = 0,
    delivery_fee_minor: int = 0,
    packaging_fee_minor: int = 0,
) -> dict[str, int]:
    """Compute authoritative order-level totals in integer minor currency units."""
    if any(
        val < 0
        for val in (discount_minor, service_charge_minor, delivery_fee_minor, packaging_fee_minor)
    ):
        raise OrderingDomainError("Fees and discounts cannot be negative.")
    subtotal = sum(line_subtotals_minor)
    tax = sum(line_taxes_minor)
    applied_discount = min(discount_minor, subtotal)
    grand_total = max(
        0,
        subtotal
        - applied_discount
        + tax
        + service_charge_minor
        + delivery_fee_minor
        + packaging_fee_minor,
    )
    return {
        "subtotal_minor": subtotal,
        "discount_minor": applied_discount,
        "tax_minor": tax,
        "service_charge_minor": service_charge_minor,
        "delivery_fee_minor": delivery_fee_minor,
        "packaging_fee_minor": packaging_fee_minor,
        "grand_total_minor": grand_total,
    }
