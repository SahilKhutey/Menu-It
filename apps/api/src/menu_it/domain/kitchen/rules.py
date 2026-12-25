"""Pure domain rules, state machines, sorting & prep estimation for Phase 10 Kitchen."""

from __future__ import annotations

import secrets
from datetime import UTC, datetime
from enum import StrEnum


class KitchenTicketStatus(StrEnum):
    QUEUED = "queued"
    ACKNOWLEDGED = "acknowledged"
    IN_PROGRESS = "in_progress"
    ON_HOLD = "on_hold"
    BLOCKED = "blocked"
    READY = "ready"
    HANDED_OVER = "handed_over"
    CANCELLED = "cancelled"


class KitchenItemStatus(StrEnum):
    QUEUED = "queued"
    PREPARING = "preparing"
    ON_HOLD = "on_hold"
    BLOCKED = "blocked"
    READY = "ready"
    HANDED_OVER = "handed_over"
    CANCELLED = "cancelled"


class KitchenPriority(StrEnum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    URGENT = "urgent"


class StationType(StrEnum):
    HOT_KITCHEN = "HOT_KITCHEN"
    COLD_KITCHEN = "COLD_KITCHEN"
    GRILL = "GRILL"
    FRYER = "FRYER"
    BAKERY = "BAKERY"
    DESSERT = "DESSERT"
    BEVERAGE = "BEVERAGE"
    BAR = "BAR"
    PACKING = "PACKING"
    EXPO = "EXPO"


class KitchenDomainError(ValueError):
    """Raised when a kitchen ticket, item, station, or fulfillment invariant fails."""


_TICKET_TRANSITIONS: dict[KitchenTicketStatus, set[KitchenTicketStatus]] = {
    KitchenTicketStatus.QUEUED: {
        KitchenTicketStatus.ACKNOWLEDGED,
        KitchenTicketStatus.CANCELLED,
    },
    KitchenTicketStatus.ACKNOWLEDGED: {
        KitchenTicketStatus.IN_PROGRESS,
        KitchenTicketStatus.ON_HOLD,
        KitchenTicketStatus.CANCELLED,
    },
    KitchenTicketStatus.IN_PROGRESS: {
        KitchenTicketStatus.ON_HOLD,
        KitchenTicketStatus.BLOCKED,
        KitchenTicketStatus.READY,
        KitchenTicketStatus.CANCELLED,
    },
    KitchenTicketStatus.ON_HOLD: {
        KitchenTicketStatus.IN_PROGRESS,
        KitchenTicketStatus.BLOCKED,
        KitchenTicketStatus.CANCELLED,
    },
    KitchenTicketStatus.BLOCKED: {
        KitchenTicketStatus.IN_PROGRESS,
        KitchenTicketStatus.CANCELLED,
    },
    KitchenTicketStatus.READY: {
        KitchenTicketStatus.HANDED_OVER,
        KitchenTicketStatus.CANCELLED,
    },
    KitchenTicketStatus.HANDED_OVER: set(),
    KitchenTicketStatus.CANCELLED: set(),
}

_ITEM_TRANSITIONS: dict[KitchenItemStatus, set[KitchenItemStatus]] = {
    KitchenItemStatus.QUEUED: {
        KitchenItemStatus.PREPARING,
        KitchenItemStatus.ON_HOLD,
        KitchenItemStatus.CANCELLED,
    },
    KitchenItemStatus.PREPARING: {
        KitchenItemStatus.ON_HOLD,
        KitchenItemStatus.BLOCKED,
        KitchenItemStatus.READY,
        KitchenItemStatus.CANCELLED,
    },
    KitchenItemStatus.ON_HOLD: {
        KitchenItemStatus.PREPARING,
        KitchenItemStatus.BLOCKED,
        KitchenItemStatus.CANCELLED,
    },
    KitchenItemStatus.BLOCKED: {
        KitchenItemStatus.PREPARING,
        KitchenItemStatus.CANCELLED,
    },
    KitchenItemStatus.READY: {
        KitchenItemStatus.HANDED_OVER,
        KitchenItemStatus.CANCELLED,
    },
    KitchenItemStatus.HANDED_OVER: set(),
    KitchenItemStatus.CANCELLED: set(),
}

_PRIORITY_RANK: dict[str, int] = {
    KitchenPriority.URGENT.value: 0,
    KitchenPriority.HIGH.value: 1,
    KitchenPriority.NORMAL.value: 2,
    KitchenPriority.LOW.value: 3,
}


def validate_kitchen_ticket_transition(
    current: str, target: str
) -> tuple[KitchenTicketStatus, KitchenTicketStatus]:
    try:
        curr_enum = KitchenTicketStatus(current)
        tgt_enum = KitchenTicketStatus(target)
    except ValueError as exc:
        raise KitchenDomainError(f"Unsupported ticket status '{current}' -> '{target}'.") from exc
    if tgt_enum not in _TICKET_TRANSITIONS[curr_enum]:
        raise KitchenDomainError(
            f"Ticket transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def validate_kitchen_item_transition(
    current: str, target: str
) -> tuple[KitchenItemStatus, KitchenItemStatus]:
    try:
        curr_enum = KitchenItemStatus(current)
        tgt_enum = KitchenItemStatus(target)
    except ValueError as exc:
        raise KitchenDomainError(f"Unsupported item status '{current}' -> '{target}'.") from exc
    if tgt_enum not in _ITEM_TRANSITIONS[curr_enum]:
        raise KitchenDomainError(
            f"Item transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def is_ticket_ready(items: list[tuple[str, int, int]]) -> bool:
    """Return True iff at least one non-cancelled item exists and all are ready & complete."""
    required = [row for row in items if row[0] != KitchenItemStatus.CANCELLED.value]
    if not required:
        return False
    return all(
        status == KitchenItemStatus.READY.value and completed_qty == qty and qty > 0
        for status, qty, completed_qty in required
    )


def estimate_parallel_prep_seconds(
    station_durations_seconds: dict[str, int],
    *,
    assembly_buffer_seconds: int = 120,
) -> int:
    """Parallel station model: max(station_totals) + assembly buffer."""
    if assembly_buffer_seconds < 0:
        raise KitchenDomainError("Assembly buffer cannot be negative.")
    if not station_durations_seconds:
        return assembly_buffer_seconds
    max_station = max(max(0, sec) for sec in station_durations_seconds.values())
    return max_station + assembly_buffer_seconds


def compute_queue_sort_key(priority: str, queued_at: datetime) -> tuple[int, float]:
    """Urgent -> High -> Normal -> Low, then FIFO by queue entry time."""
    rank = _PRIORITY_RANK.get(priority, 2)
    ts = queued_at.astimezone(UTC).timestamp() if queued_at.tzinfo else queued_at.timestamp()
    return (rank, ts)


def generate_ticket_number() -> str:
    return f"K-{secrets.token_hex(2).upper()}"
