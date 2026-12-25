"""Pure domain rules, state machines, and validators for Phase 07 Table & Dining Operations."""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta
from enum import StrEnum


class TableShape(StrEnum):
    RECTANGLE = "RECTANGLE"
    SQUARE = "SQUARE"
    CIRCLE = "CIRCLE"
    OVAL = "OVAL"


class TableType(StrEnum):
    STANDARD = "STANDARD"
    BOOTH = "BOOTH"
    BAR = "BAR"
    OUTDOOR = "OUTDOOR"
    PRIVATE = "PRIVATE"


class TableOperationalStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    OCCUPIED = "OCCUPIED"
    RESERVED = "RESERVED"
    HELD = "HELD"
    CLEANING = "CLEANING"
    OUT_OF_SERVICE = "OUT_OF_SERVICE"


class ReservationStatus(StrEnum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CHECKED_IN = "CHECKED_IN"
    SEATED = "SEATED"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"
    NO_SHOW = "NO_SHOW"


class ReservationSource(StrEnum):
    STAFF = "STAFF"
    PHONE = "PHONE"
    WEB = "WEB"
    QR = "QR"
    PARTNER = "PARTNER"


class DiningSessionStatus(StrEnum):
    OPEN = "OPEN"
    ACTIVE = "ACTIVE"
    BILLING = "BILLING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class StaffAssignmentRole(StrEnum):
    SERVER = "SERVER"
    ASSISTANT_SERVER = "ASSISTANT_SERVER"
    HOST = "HOST"
    SUPERVISOR = "SUPERVISOR"
    MANAGER = "MANAGER"


class TableOperationsDomainError(ValueError):
    """Raised when a table, floor, reservation, or session domain rule is violated."""


class TableTransitionError(TableOperationsDomainError):
    """Raised on invalid table, reservation, or session state transitions."""


_ALLOWED_TABLE_TRANSITIONS: dict[TableOperationalStatus, set[TableOperationalStatus]] = {
    TableOperationalStatus.AVAILABLE: {
        TableOperationalStatus.RESERVED,
        TableOperationalStatus.HELD,
        TableOperationalStatus.OCCUPIED,
        TableOperationalStatus.OUT_OF_SERVICE,
    },
    TableOperationalStatus.RESERVED: {
        TableOperationalStatus.OCCUPIED,
        TableOperationalStatus.AVAILABLE,
        TableOperationalStatus.OUT_OF_SERVICE,
    },
    TableOperationalStatus.HELD: {
        TableOperationalStatus.OCCUPIED,
        TableOperationalStatus.AVAILABLE,
        TableOperationalStatus.OUT_OF_SERVICE,
    },
    TableOperationalStatus.OCCUPIED: {
        TableOperationalStatus.CLEANING,
    },
    TableOperationalStatus.CLEANING: {
        TableOperationalStatus.AVAILABLE,
        TableOperationalStatus.OUT_OF_SERVICE,
    },
    TableOperationalStatus.OUT_OF_SERVICE: {
        TableOperationalStatus.AVAILABLE,
    },
}

_ALLOWED_RESERVATION_TRANSITIONS: dict[ReservationStatus, set[ReservationStatus]] = {
    ReservationStatus.PENDING: {
        ReservationStatus.CONFIRMED,
        ReservationStatus.CHECKED_IN,
        ReservationStatus.CANCELLED,
    },
    ReservationStatus.CONFIRMED: {
        ReservationStatus.CHECKED_IN,
        ReservationStatus.CANCELLED,
        ReservationStatus.NO_SHOW,
    },
    ReservationStatus.CHECKED_IN: {
        ReservationStatus.SEATED,
        ReservationStatus.CANCELLED,
    },
    ReservationStatus.SEATED: {
        ReservationStatus.COMPLETED,
    },
    ReservationStatus.COMPLETED: set(),
    ReservationStatus.CANCELLED: set(),
    ReservationStatus.NO_SHOW: set(),
}

_ALLOWED_SESSION_TRANSITIONS: dict[DiningSessionStatus, set[DiningSessionStatus]] = {
    DiningSessionStatus.OPEN: {
        DiningSessionStatus.ACTIVE,
        DiningSessionStatus.CANCELLED,
    },
    DiningSessionStatus.ACTIVE: {
        DiningSessionStatus.BILLING,
        DiningSessionStatus.COMPLETED,
        DiningSessionStatus.CANCELLED,
    },
    DiningSessionStatus.BILLING: {
        DiningSessionStatus.ACTIVE,
        DiningSessionStatus.COMPLETED,
    },
    DiningSessionStatus.COMPLETED: set(),
    DiningSessionStatus.CANCELLED: set(),
}


def validate_table_transition(
    current: str,
    target: str,
) -> tuple[TableOperationalStatus, TableOperationalStatus]:
    try:
        curr_enum = TableOperationalStatus(current)
        tgt_enum = TableOperationalStatus(target)
    except ValueError as exc:
        raise TableTransitionError(f"Unsupported table status '{current}' -> '{target}'.") from exc

    if curr_enum == tgt_enum:
        return curr_enum, tgt_enum
    if tgt_enum not in _ALLOWED_TABLE_TRANSITIONS[curr_enum]:
        raise TableTransitionError(
            f"Table transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def validate_reservation_transition(
    current: str,
    target: str,
) -> tuple[ReservationStatus, ReservationStatus]:
    try:
        curr_enum = ReservationStatus(current)
        tgt_enum = ReservationStatus(target)
    except ValueError as exc:
        raise TableTransitionError(
            f"Unsupported reservation status '{current}' -> '{target}'."
        ) from exc

    if tgt_enum not in _ALLOWED_RESERVATION_TRANSITIONS[curr_enum]:
        raise TableTransitionError(
            f"Reservation transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def validate_session_transition(
    current: str,
    target: str,
) -> tuple[DiningSessionStatus, DiningSessionStatus]:
    try:
        curr_enum = DiningSessionStatus(current)
        tgt_enum = DiningSessionStatus(target)
    except ValueError as exc:
        raise TableTransitionError(
            f"Unsupported session status '{current}' -> '{target}'."
        ) from exc

    if tgt_enum not in _ALLOWED_SESSION_TRANSITIONS[curr_enum]:
        raise TableTransitionError(
            f"Session transition '{curr_enum.value}' -> '{tgt_enum.value}' is not permitted."
        )
    return curr_enum, tgt_enum


def validate_party_capacity(
    party_size: int,
    tables_capacity: list[tuple[int, int]],
    *,
    enforce_min: bool = False,
) -> None:
    """Validate party_size against single or combined table capacities."""
    if party_size <= 0:
        raise TableOperationsDomainError("Party size must be greater than zero.")
    if not tables_capacity:
        raise TableOperationsDomainError("At least one table must be selected.")

    total_max = sum(cap_max for _, cap_max in tables_capacity)
    if party_size > total_max:
        raise TableOperationsDomainError(
            f"Party size {party_size} exceeds combined table capacity ({total_max})."
        )
    if enforce_min and len(tables_capacity) == 1:
        cap_min = tables_capacity[0][0]
        if party_size < cap_min:
            raise TableOperationsDomainError(
                f"Party size {party_size} is below table minimum capacity ({cap_min})."
            )


def intervals_overlap(
    start_a: datetime,
    duration_a_minutes: int,
    start_b: datetime,
    duration_b_minutes: int,
    *,
    buffer_before_minutes: int = 0,
    buffer_after_minutes: int = 0,
) -> bool:
    """Return True if two reservation windows overlap including buffers."""
    a_start = start_a - timedelta(minutes=buffer_before_minutes)
    a_end = start_a + timedelta(minutes=duration_a_minutes + buffer_after_minutes)
    b_start = start_b - timedelta(minutes=buffer_before_minutes)
    b_end = start_b + timedelta(minutes=duration_b_minutes + buffer_after_minutes)
    return a_start < b_end and b_start < a_end


def generate_public_table_token() -> str:
    """Generate a high-entropy opaque token for /r/{slug}/t/{token}."""
    return secrets.token_urlsafe(16)


def generate_reference_code(prefix: str) -> str:
    """Generate a short human-readable operational reference code."""
    return f"{prefix}-{secrets.token_hex(3).upper()}"
