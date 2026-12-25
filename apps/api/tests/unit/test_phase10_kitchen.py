"""Phase 10 Kitchen & Order Fulfillment unit tests."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from menu_it.domain.base.errors import BusinessRuleViolationError, ConcurrencyConflictError
from menu_it.domain.kitchen.rules import (
    KitchenDomainError,
    KitchenItemStatus,
    KitchenTicketStatus,
    compute_queue_sort_key,
    estimate_parallel_prep_seconds,
    is_ticket_ready,
    validate_kitchen_item_transition,
    validate_kitchen_ticket_transition,
)
from menu_it.services.kitchen import (
    KitchenFulfillmentService,
    KitchenLifecycleService,
    KitchenQueueService,
)


def test_kitchen_ticket_and_item_transitions() -> None:
    assert validate_kitchen_ticket_transition("queued", "acknowledged")[1] == (
        KitchenTicketStatus.ACKNOWLEDGED
    )
    assert validate_kitchen_ticket_transition("acknowledged", "in_progress")[1] == (
        KitchenTicketStatus.IN_PROGRESS
    )
    assert validate_kitchen_ticket_transition("in_progress", "ready")[1] == (
        KitchenTicketStatus.READY
    )
    with pytest.raises(KitchenDomainError):
        validate_kitchen_ticket_transition("queued", "ready")
    with pytest.raises(KitchenDomainError):
        validate_kitchen_ticket_transition("handed_over", "in_progress")

    assert validate_kitchen_item_transition("queued", "preparing")[1] == KitchenItemStatus.PREPARING
    assert validate_kitchen_item_transition("preparing", "ready")[1] == KitchenItemStatus.READY
    with pytest.raises(KitchenDomainError):
        validate_kitchen_item_transition("queued", "ready")


def test_ticket_readiness_requires_all_non_cancelled_items() -> None:
    assert is_ticket_ready([("ready", 2, 2), ("ready", 1, 1)]) is True
    assert is_ticket_ready([("ready", 2, 2), ("cancelled", 1, 0)]) is True
    assert is_ticket_ready([("ready", 2, 2), ("preparing", 1, 0)]) is False
    assert is_ticket_ready([("ready", 2, 1)]) is False
    assert is_ticket_ready([]) is False


def test_parallel_station_estimation_and_queue_sorting() -> None:
    est = estimate_parallel_prep_seconds(
        {"grill": 720, "hot_kitchen": 540, "beverage": 240},
        assembly_buffer_seconds=120,
    )
    assert est == 840

    now = datetime(2026, 11, 28, 12, 0, tzinfo=UTC)
    items = [
        ("normal", now),
        ("urgent", now + timedelta(minutes=5)),
        ("high", now + timedelta(minutes=1)),
    ]
    sorted_items = sorted(items, key=lambda x: compute_queue_sort_key(x[0], x[1]))
    assert [s[0] for s in sorted_items] == ["urgent", "high", "normal"]


@pytest.mark.asyncio
async def test_duplicate_order_event_returns_existing_ticket() -> None:
    org_id = uuid4()
    order_id = uuid4()
    existing_ticket = SimpleNamespace(id=uuid4(), order_id=order_id, ticket_number="K-1001")

    session = AsyncMock()
    inbox_res = MagicMock()
    inbox_res.scalar_one_or_none.return_value = SimpleNamespace(id=uuid4())
    ticket_res = MagicMock()
    ticket_res.scalar_one_or_none.return_value = existing_ticket
    session.execute = AsyncMock(side_effect=[inbox_res, ticket_res])

    res = await KitchenQueueService(session).ingest_accepted_order(
        organization_id=org_id, order_id=order_id, event_id="evt-dup-1"
    )
    assert res.ticket_number == "K-1001"


@pytest.mark.asyncio
async def test_ticket_transition_stale_version_and_hold_reason_required() -> None:
    org_id = uuid4()
    ticket_id = uuid4()
    ticket = SimpleNamespace(
        id=ticket_id,
        organization_id=org_id,
        branch_id=uuid4(),
        order_id=uuid4(),
        status="in_progress",
        version=5,
        started_at=datetime.now(UTC),
    )

    session = AsyncMock()
    t_res = MagicMock()
    t_res.scalar_one_or_none.return_value = ticket
    session.execute = AsyncMock(return_value=t_res)

    svc = KitchenLifecycleService(session)
    with pytest.raises(ConcurrencyConflictError):
        await svc.transition_ticket(
            organization_id=org_id,
            ticket_id=ticket_id,
            target_status="ready",
            actor_id=uuid4(),
            expected_version=4,
        )

    with pytest.raises(BusinessRuleViolationError):
        await svc.transition_ticket(
            organization_id=org_id,
            ticket_id=ticket_id,
            target_status="on_hold",
            actor_id=uuid4(),
            expected_version=5,
            reason="",
        )


@pytest.mark.asyncio
async def test_fulfillment_rejects_non_ready_ticket() -> None:
    org_id = uuid4()
    order_id = uuid4()
    ticket = SimpleNamespace(
        id=uuid4(),
        organization_id=org_id,
        branch_id=uuid4(),
        order_id=order_id,
        status="in_progress",
    )

    session = AsyncMock()
    t_res = MagicMock()
    t_res.scalar_one_or_none.return_value = ticket
    session.execute = AsyncMock(return_value=t_res)

    with pytest.raises(BusinessRuleViolationError):
        await KitchenFulfillmentService(session).complete_handoff(
            organization_id=org_id,
            order_id=order_id,
            fulfillment_type="DINE_IN",
            actor_id=uuid4(),
        )
