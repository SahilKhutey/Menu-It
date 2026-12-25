"""Ingress rate-limiting middleware backed by Redis or in-memory limiter (FCD-11 WP-06)."""

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from menu_it.api.dependencies.request_context import get_request_id
from menu_it.api.exceptions.responses import json_error_response
from menu_it.api.schemas.errors import ErrorCode
from menu_it.core.config import get_settings
from menu_it.platform.security.rate_limit import InMemoryRateLimiter


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Apply per-IP sliding-window quotas, with stricter limits on auth routes."""

    def __init__(self, app) -> None:
        super().__init__(app)
        self._fallback = InMemoryRateLimiter()

    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        settings = get_settings()
        if not settings.rate_limit_enabled or request.method == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if path.startswith(f"{settings.api_prefix}/health") or path.endswith("/metrics"):
            return await call_next(request)

        limiter = getattr(request.app.state, "rate_limiter", None) or self._fallback
        client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (
            request.client.host if request.client else "unknown"
        )
        is_auth_route = path.startswith(f"{settings.api_prefix}/auth/") and not path.endswith(
            "/auth/refresh"
        )
        limit = (
            settings.rate_limit_auth_per_minute
            if is_auth_route
            else settings.rate_limit_default_per_minute
        )
        bucket = "auth" if is_auth_route else "api"
        result = await limiter.check_rate_limit(
            key=f"{bucket}:{client_ip}",
            limit=limit,
            window_seconds=60,
        )
        if not result.allowed:
            return json_error_response(
                code=ErrorCode.RATE_LIMIT_EXCEEDED.value,
                message="Too many requests. Please slow down and try again shortly.",
                request_id=get_request_id(request),
                status_code=429,
                headers={
                    "Retry-After": str(result.retry_after),
                    "X-RateLimit-Limit": str(result.limit),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(result.reset_seconds),
                },
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Limit"] = str(result.limit)
        response.headers["X-RateLimit-Remaining"] = str(result.remaining)
        response.headers["X-RateLimit-Reset"] = str(result.reset_seconds)
        return response
