"""Phase 07 Table & Dining Operations unit tests."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from menu_it.domain.base.errors import BusinessRuleViolationError, ConcurrencyConflictError
from menu_it.domain.table_operations.rules import (
    DiningSessionStatus,
    ReservationStatus,
    TableOperationalStatus,
    TableOperationsDomainError,
    TableTransitionError,
    generate_public_table_token,
    intervals_overlap,
    validate_party_capacity,
    validate_reservation_transition,
    validate_session_transition,
    validate_table_transition,
)
from menu_it.services.table_operations import TableStatusService


def test_table_status_transitions() -> None:
    assert validate_table_transition("AVAILABLE", "OCCUPIED") == (
        TableOperationalStatus.AVAILABLE,
        TableOperationalStatus.OCCUPIED,
    )
    assert validate_table_transition("OCCUPIED", "CLEANING") == (
        TableOperationalStatus.OCCUPIED,
        TableOperationalStatus.CLEANING,
    )
    assert validate_table_transition("CLEANING", "AVAILABLE") == (
        TableOperationalStatus.CLEANING,
        TableOperationalStatus.AVAILABLE,
    )
    with pytest.raises(TableTransitionError):
        validate_table_transition("OCCUPIED", "AVAILABLE")


def test_reservation_lifecycle_transitions() -> None:
    assert validate_reservation_transition("PENDING", "CONFIRMED")[1] == ReservationStatus.CONFIRMED
    assert (
        validate_reservation_transition("CONFIRMED", "CHECKED_IN")[1]
        == ReservationStatus.CHECKED_IN
    )
    assert validate_reservation_transition("CHECKED_IN", "SEATED")[1] == ReservationStatus.SEATED
    assert validate_reservation_transition("SEATED", "COMPLETED")[1] == ReservationStatus.COMPLETED
    with pytest.raises(TableTransitionError):
        validate_reservation_transition("COMPLETED", "CANCELLED")


def test_session_lifecycle_transitions() -> None:
    assert validate_session_transition("OPEN", "ACTIVE")[1] == DiningSessionStatus.ACTIVE
    assert validate_session_transition("ACTIVE", "BILLING")[1] == DiningSessionStatus.BILLING
    assert validate_session_transition("BILLING", "ACTIVE")[1] == DiningSessionStatus.ACTIVE
    assert validate_session_transition("BILLING", "COMPLETED")[1] == DiningSessionStatus.COMPLETED
    with pytest.raises(TableTransitionError):
        validate_session_transition("COMPLETED", "ACTIVE")


def test_party_capacity_single_and_combined_tables() -> None:
    validate_party_capacity(4, [(2, 4)])
    validate_party_capacity(7, [(2, 4), (2, 4)])
    with pytest.raises(TableOperationsDomainError):
        validate_party_capacity(6, [(2, 4)])
    with pytest.raises(TableOperationsDomainError):
        validate_party_capacity(0, [(1, 4)])


def test_reservation_intervals_overlap_with_buffers() -> None:
    base = datetime(2026, 11, 28, 19, 0, tzinfo=UTC)
    assert intervals_overlap(base, 90, base + timedelta(minutes=60), 60) is True
    assert intervals_overlap(base, 90, base + timedelta(minutes=90), 60) is False
    assert (
        intervals_overlap(
            base,
            90,
            base + timedelta(minutes=90),
            60,
            buffer_after_minutes=15,
        )
        is True
    )


def test_public_table_token_is_high_entropy() -> None:
    t1 = generate_public_table_token()
    t2 = generate_public_table_token()
    assert len(t1) >= 16
    assert t1 != t2


@pytest.mark.asyncio
async def test_table_status_service_stale_version_and_occupied_guard() -> None:
    org_id = uuid4()
    table_id = uuid4()

    table = SimpleNamespace(
        id=table_id,
        organization_id=org_id,
        restaurant_id=uuid4(),
        branch_id=uuid4(),
        table_code="T-01",
        operational_status="OCCUPIED",
        version=3,
        held_until=None,
    )

    session = AsyncMock()
    session.add = MagicMock()
    session.flush = AsyncMock()

    tbl_res = MagicMock()
    tbl_res.scalar_one_or_none.return_value = table
    active_link_res = MagicMock()
    active_link_res.scalar_one_or_none.return_value = SimpleNamespace(id=uuid4())

    session.execute = AsyncMock(side_effect=[tbl_res, tbl_res, active_link_res])

    svc = TableStatusService(session)

    # Stale expected_version -> ConcurrencyConflictError
    with pytest.raises(ConcurrencyConflictError):
        await svc.transition_status(
            organization_id=org_id,
            table_id=table_id,
            new_status="CLEANING",
            actor_id=uuid4(),
            expected_version=2,
        )

    # Occupied table cannot be forced available while active session exists
    with pytest.raises(BusinessRuleViolationError):
        await svc.transition_status(
            organization_id=org_id,
            table_id=table_id,
            new_status="AVAILABLE",
            actor_id=uuid4(),
        )
