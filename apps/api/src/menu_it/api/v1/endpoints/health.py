"""Health, liveness, and operational readiness endpoints (FCD-02, FCD-07, FCD-09 WP-08)."""

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, ConfigDict
from sqlalchemy import text

from menu_it.core.config import get_settings
from menu_it.database.session import AsyncSessionFactory
from menu_it.platform.container import PlatformServices
from menu_it.schemas.health import HealthResponse, ReadinessResponse

router = APIRouter()


class PlatformComponentHealth(BaseModel):
    """Component-specific operational status without leaking credentials or paths."""

    model_config = ConfigDict(extra="ignore")

    database: str
    storage: str
    notifications: str
    redis: str = "operational"
    jobs: str = "operational"


class PlatformHealthResponse(BaseModel):
    """Aggregated platform health report."""

    model_config = ConfigDict(extra="forbid")

    status: str
    application: str
    version: str
    components: PlatformComponentHealth


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Application Health Check",
)
async def health_check() -> HealthResponse:
    """Return basic application health."""
    settings = get_settings()
    return HealthResponse(
        status="healthy",
        application=settings.app_name,
        version=settings.app_version,
    )


@router.get(
    "/health/live",
    summary="Application Liveness Probe",
)
async def liveness_check() -> dict[str, str]:
    """Indicate that the process is responsive."""
    return {"status": "alive"}


@router.get(
    "/health/ready",
    response_model=ReadinessResponse,
    summary="Application Readiness Probe",
)
async def readiness_check(request: Request) -> ReadinessResponse:
    """Indicate whether the application runtime is ready to accept requests."""
    is_ready = getattr(request.app.state, "runtime_ready", False)
    if not is_ready:
        raise HTTPException(
            status_code=503,
            detail="Application runtime is not ready.",
        )

    # Bounded SELECT 1 database connectivity check if required
    if getattr(request.app.state, "require_database", False):
        try:
            async with AsyncSessionFactory() as session:
                await session.execute(text("SELECT 1"))
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail="Database dependency is unreachable.",
            ) from exc

    return ReadinessResponse(
        status="ready",
        ready=True,
    )


@router.get(
    "/health/platform",
    response_model=PlatformHealthResponse,
    summary="Platform Services Health Probe",
)
async def platform_health_check(request: Request) -> PlatformHealthResponse:
    """Check readiness of platform subcomponents (database, storage, notifications)."""
    settings = get_settings()
    services: PlatformServices | None = getattr(request.app.state, "platform_services", None)

    # 1. Database Check
    db_status = "healthy"
    try:
        async with AsyncSessionFactory() as session:
            await session.execute(text("SELECT 1"))
    except Exception:
        db_status = "unreachable"

    # 2. Storage Check
    storage_status = "healthy"
    if services:
        try:
            # Check root storage accessibility
            exists = await services.file_storage.exists(key="__health_probe__")
            storage_status = "healthy" if exists is not None else "degraded"
        except Exception:
            storage_status = "unhealthy"

    # 3. Notification & Jobs Check (reflect real provider and queue configuration)
    if settings.notification_email_enabled and settings.notification_email_provider == "smtp":
        notif_status = "operational" if settings.smtp_host.strip() else "misconfigured"
    else:
        notif_status = "console_only"

    jobs_status = "degraded"
    try:
        async with AsyncSessionFactory() as session:
            await session.execute(text("SELECT 1 FROM notifications LIMIT 1"))
            await session.execute(text("SELECT 1 FROM background_jobs LIMIT 1"))
        jobs_status = "operational" if settings.worker_enabled else "disabled"
    except Exception:
        notif_status = "degraded"
        jobs_status = "degraded"

    # 4. Redis & Cache Check (probe actual backend without swallowing failures)
    redis_status = "in_memory"
    if services and services.cache_backend_type == "redis":
        try:
            backend = services.cache_service.backend
            client = getattr(backend, "client", None) or getattr(backend, "_client", None)
            if client is not None and hasattr(client, "ping"):
                await client.ping()
                redis_status = "operational"
            else:
                await backend.exists("__health_probe__")
                redis_status = "operational"
        except Exception:
            redis_status = "unavailable"
    elif not settings.cache_enabled:
        redis_status = "disabled"

    overall_status = "healthy"
    if db_status != "healthy":
        overall_status = "unhealthy"
    elif (
        storage_status != "healthy"
        or redis_status in {"unavailable", "degraded"}
        or notif_status in {"misconfigured", "degraded"}
        or jobs_status == "degraded"
    ):
        overall_status = "degraded"

    return PlatformHealthResponse(
        status=overall_status,
        application=settings.app_name,
        version=settings.app_version,
        components=PlatformComponentHealth(
            database=db_status,
            storage=storage_status,
            notifications=notif_status,
            redis=redis_status,
            jobs=jobs_status,
        ),
    )


@router.get(
    "/health/dependencies",
    response_model=PlatformHealthResponse,
    summary="Dependency Health Probe",
)
async def dependencies_health_check(request: Request) -> PlatformHealthResponse:
    """Expose sanitized dependency health status without internal hostnames or secrets."""
    return await platform_health_check(request)
