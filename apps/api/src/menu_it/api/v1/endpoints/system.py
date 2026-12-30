"""System information and runtime capabilities endpoints."""

from typing import Any

from fastapi import APIRouter

from menu_it.core.config import get_settings

router = APIRouter()

ACTIVE_MODULES: tuple[str, ...] = (
    "identity",
    "organizations",
    "restaurants",
    "branches",
    "configuration",
    "menus",
    "publishing",
    "table_operations",
    "ordering",
    "payments",
    "billing",
    "kitchen",
    "customer_experience",
    "analytics_admin",
)


@router.get(
    "/system/info",
    summary="Non-Sensitive System Information",
)
async def system_information() -> dict[str, str]:
    """Return non-sensitive application metadata."""
    settings = get_settings()
    return {
        "application": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "api_prefix": settings.api_prefix,
    }


@router.get(
    "/system/capabilities",
    summary="Non-Sensitive Runtime Capabilities",
)
async def system_capabilities() -> dict[str, Any]:
    """Return non-secret runtime feature flags and defaults for web and admin clients."""
    settings = get_settings()
    online_payments_enabled = (
        bool(settings.payments_enabled)
        and settings.payment_gateway_mode != "disabled"
        and (
            settings.payment_gateway_mode == "sandbox"
            or bool(settings.razorpay_key_id and settings.razorpay_key_secret)
        )
    )
    return {
        "application": settings.app_name,
        "version": settings.app_version,
        "environment": settings.app_env,
        "api_prefix": settings.api_prefix,
        "defaults": {
            "locale": settings.default_locale,
            "timezone": settings.default_timezone,
            "currency": settings.default_currency,
        },
        "payments": {
            "enabled": bool(settings.payments_enabled),
            "gateway_mode": settings.payment_gateway_mode,
            "online_payments_enabled": online_payments_enabled,
            "provider": "razorpay" if online_payments_enabled else "cash",
        },
        "notifications": {
            "email_enabled": bool(settings.notification_email_enabled),
            "email_provider": settings.notification_email_provider,
        },
        "storage": {
            "backend": settings.file_storage_backend,
            "max_upload_bytes": settings.file_max_upload_bytes,
        },
        "rate_limit_enabled": bool(settings.rate_limit_enabled),
        "modules": list(ACTIVE_MODULES),
    }
