"""In-process async pub/sub broker for real-time SSE streams (Kitchen & Floor Ops)."""

from __future__ import annotations

import asyncio
import contextlib
from collections import defaultdict
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any
from uuid import UUID


class BranchEventBroker:
    """Fan-out event broker keyed by (channel, branch_id) for live Server-Sent Events."""

    def __init__(self) -> None:
        self._subscribers: dict[tuple[str, str], set[asyncio.Queue[dict[str, Any]]]] = defaultdict(
            set
        )

    @asynccontextmanager
    async def subscribe(
        self, channel: str, branch_id: UUID | str
    ) -> AsyncIterator[asyncio.Queue[dict[str, Any]]]:
        key = (channel, str(branch_id))
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=100)
        self._subscribers[key].add(queue)
        try:
            yield queue
        finally:
            subs = self._subscribers.get(key)
            if subs is not None:
                subs.discard(queue)
                if not subs:
                    self._subscribers.pop(key, None)

    async def publish(
        self, channel: str, branch_id: UUID | str, event: str, payload: dict[str, Any]
    ) -> None:
        key = (channel, str(branch_id))
        message = {"event": event, "data": payload}
        for queue in list(self._subscribers.get(key, ())):
            if queue.full():
                with contextlib.suppress(asyncio.QueueEmpty):
                    queue.get_nowait()
            with contextlib.suppress(asyncio.QueueFull):
                queue.put_nowait(message)


branch_event_broker = BranchEventBroker()
