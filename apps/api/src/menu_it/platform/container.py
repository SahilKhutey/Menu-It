"""Platform service composition root and dependency container (FCD-09 WP-07)."""

import socket
import time
from dataclasses import dataclass
from urllib.parse import urlparse

from menu_it.core.config import Settings, get_settings
from menu_it.platform.audit.contracts import AuditEventPublisher
from menu_it.platform.audit.publisher import LoggingAuditEventPublisher
from menu_it.platform.cache.contracts import InMemoryCacheBackend
from menu_it.platform.cache.service import CacheService
from menu_it.platform.common.clock import Clock, SystemClock
from menu_it.platform.files.domain.storage import FileStorage
from menu_it.platform.files.infrastructure.s3_storage import build_file_storage
from menu_it.platform.notifications.application.renderer import TemplateRenderer
from menu_it.platform.notifications.application.service import NotificationService
from menu_it.platform.notifications.domain.contracts import NotificationChannel
from menu_it.platform.notifications.infrastructure.email_adapter import (
    EmailNotificationAdapter,
    build_email_provider,
)
from menu_it.platform.security.rate_limit import InMemoryRateLimiter, RateLimiter, RedisRateLimiter


@dataclass(frozen=True)
class PlatformServices:
    """Singleton platform services composition container."""

    settings: Settings
    clock: Clock
    file_storage: FileStorage
    notification_service: NotificationService
    audit_publisher: AuditEventPublisher
    cache_service: CacheService
    rate_limiter: RateLimiter
    cache_backend_type: str = "in_memory"


_redis_unavailable_until: float = 0.0


def _is_redis_tcp_reachable(redis_url: str, timeout: float = 0.15) -> bool:
    """Fast TCP probe avoiding 5s connection timeouts when Redis is absent locally."""
    global _redis_unavailable_until
    if time.monotonic() < _redis_unavailable_until:
        return False
    parsed = urlparse(redis_url)
    host = parsed.hostname or "localhost"
    port = parsed.port or 6379
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        _redis_unavailable_until = time.monotonic() + 30.0
        return False


def build_platform_services(settings: Settings | None = None) -> PlatformServices:
    """Construct platform service adapters and register dependencies."""
    cfg = settings or get_settings()
    clock = SystemClock()
    audit_pub = LoggingAuditEventPublisher()

    # File Storage (local or S3-compatible)
    storage = build_file_storage(cfg)

    # Notifications (SMTP when enabled & configured, else console/memory)
    email_provider = build_email_provider(cfg)
    renderer = TemplateRenderer()
    email_adapter = EmailNotificationAdapter(provider=email_provider, renderer=renderer)
    adapters = {NotificationChannel.EMAIL: email_adapter}
    notification_service = NotificationService(
        adapters=adapters,
        renderer=renderer,
        audit_publisher=audit_pub,
    )

    # Caching & Rate Limiting (probe Redis TCP quickly so local/test runs never stall)
    cache_backend_type = "in_memory"
    cache_backend = InMemoryCacheBackend()
    rate_limiter: RateLimiter = InMemoryRateLimiter()
    if cfg.app_env != "test" and _is_redis_tcp_reachable(cfg.redis_url):
        try:
            from menu_it.infrastructure.redis.cache_backend import RedisCacheBackend
            from menu_it.infrastructure.redis.client import create_redis_client

            redis_client = create_redis_client(settings=cfg)
            cache_backend = RedisCacheBackend(redis_client)
            cache_backend_type = "redis"
            rate_limiter = RedisRateLimiter(redis_client=redis_client)
        except Exception:
            cache_backend = InMemoryCacheBackend()
            rate_limiter = InMemoryRateLimiter()

    cache_service = CacheService(backend=cache_backend, enabled=cfg.cache_enabled)

    return PlatformServices(
        settings=cfg,
        clock=clock,
        file_storage=storage,
        notification_service=notification_service,
        audit_publisher=audit_pub,
        cache_service=cache_service,
        rate_limiter=rate_limiter,
        cache_backend_type=cache_backend_type,
    )
