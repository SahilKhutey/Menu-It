"""Standalone transactional outbox and outbound webhook background worker.

Run with: python -m menu_it.worker
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import signal
import uuid

from sqlalchemy import select

from menu_it.core.config import get_settings
from menu_it.core.logging import configure_logging
from menu_it.database.engine import engine
from menu_it.database.models.analytics_admin import WebhookEndpoint, WebhookEndpointEvent
from menu_it.database.session import AsyncSessionFactory
from menu_it.database.tenant_scope import set_database_organization_id
from menu_it.platform.container import build_platform_services
from menu_it.platform.events.dispatcher import OutboxDispatcher
from menu_it.services.analytics_admin import IntegrationAndWebhookService

logger = logging.getLogger("menu_it.worker")


async def _fanout_webhooks_for_events(
    events: list[tuple[uuid.UUID, str, dict[str, object]]],
) -> int:
    """Deliver matching active webhook endpoints for newly published outbox events."""
    if not events:
        return 0
    delivered = 0
    async with AsyncSessionFactory() as session:
        svc = IntegrationAndWebhookService(session)
        for organization_id, event_type, payload in events:
            await set_database_organization_id(session, organization_id)
            endpoints = list(
                (
                    await session.execute(
                        select(WebhookEndpoint)
                        .join(
                            WebhookEndpointEvent,
                            WebhookEndpointEvent.endpoint_id == WebhookEndpoint.id,
                        )
                        .where(
                            WebhookEndpoint.organization_id == organization_id,
                            WebhookEndpoint.status == "ACTIVE",
                            WebhookEndpointEvent.event_type == event_type,
                            WebhookEndpointEvent.enabled.is_(True),
                        )
                    )
                )
                .scalars()
                .all()
            )
            for ep in endpoints:
                try:
                    await set_database_organization_id(session, organization_id)
                    await svc.dispatch_webhook_event(
                        organization_id=organization_id,
                        endpoint=ep,
                        event_type=event_type,
                        payload=payload,
                    )
                    delivered += 1
                except Exception as exc:
                    logger.warning("Webhook delivery error for endpoint=%s: %s", ep.id, exc)
    return delivered


async def run_once(batch_size: int = 100) -> dict[str, int]:
    """Process one batch of pending outbox events and fan out matching webhooks."""
    services = build_platform_services()
    webhook_events: list[tuple[uuid.UUID, str, dict[str, object]]] = []
    published = 0
    async with AsyncSessionFactory() as session:
        dispatcher = OutboxDispatcher(session=session, services=services)
        records = await dispatcher.claim_batch(batch_size=batch_size)
        for rec in records:
            if await dispatcher.dispatch_event(rec):
                published += 1
                if rec.organization_id is not None:
                    webhook_events.append((rec.organization_id, rec.event_type, dict(rec.payload)))
        await session.commit()
    webhooks = await _fanout_webhooks_for_events(webhook_events)
    return {"webhooks_attempted": webhooks, "events_published": published}


async def run_worker_loop() -> None:
    """Continuously poll and dispatch transactional outbox events until signaled."""
    settings = get_settings()
    configure_logging(settings.log_level)
    stop_event = asyncio.Event()

    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        with contextlib.suppress(NotImplementedError):
            loop.add_signal_handler(sig, stop_event.set)

    logger.info("Menu-It outbox worker started (poll_interval=%ss)", settings.outbox_poll_interval)
    try:
        while not stop_event.is_set():
            try:
                stats = await run_once(batch_size=settings.outbox_batch_size)
                if stats["events_published"] or stats["webhooks_attempted"]:
                    logger.info("Worker batch processed: %s", stats)
            except Exception as exc:
                logger.exception("Worker batch failed: %s", exc)
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=settings.outbox_poll_interval)
            except TimeoutError:
                continue
    finally:
        await engine.dispose()
        logger.info("Menu-It outbox worker stopped cleanly.")


if __name__ == "__main__":
    asyncio.run(run_worker_loop())
