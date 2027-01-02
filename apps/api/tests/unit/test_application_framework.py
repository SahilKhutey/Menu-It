"""Tests for backend application framework capabilities and CORS hardening."""

from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi.middleware.cors import CORSMiddleware
from httpx import ASGITransport, AsyncClient

from menu_it.application import create_application


@pytest.mark.asyncio
async def test_system_capabilities_returns_runtime_flags_without_secrets() -> None:
    fake_settings = SimpleNamespace(
        app_name="Menu-It",
        app_version="0.1.0",
        app_env="production",
        api_prefix="/api/v1",
        default_locale="en",
        default_timezone="Asia/Kolkata",
        default_currency="INR",
        payments_enabled=True,
        payment_gateway_mode="live",
        razorpay_key_id="rzp_live_key_id",
        razorpay_key_secret="rzp_live_super_secret",
        notification_email_enabled=True,
        notification_email_provider="smtp",
        file_storage_backend="s3",
        file_max_upload_bytes=10485760,
        rate_limit_enabled=True,
    )
    app = create_application()
    with patch("menu_it.api.v1.endpoints.system.get_settings", return_value=fake_settings):
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://testserver"
        ) as client:
            resp = await client.get("/api/v1/system/capabilities")

    assert resp.status_code == 200
    body = resp.json()
    assert body["application"] == "Menu-It"
    assert body["payments"] == {
        "enabled": True,
        "gateway_mode": "live",
        "online_payments_enabled": True,
        "provider": "razorpay",
    }
    assert body["storage"]["backend"] == "s3"
    assert "menus" in body["modules"]
    assert "publishing" in body["modules"]
    raw = resp.text
    assert "rzp_live_super_secret" not in raw
    assert "rzp_live_key_id" not in raw


def test_cors_middleware_uses_explicit_header_allowlist_outside_test() -> None:
    fake_settings = SimpleNamespace(
        app_env="production",
        log_level="INFO",
        api_prefix="/api/v1",
        docs_enabled=False,
        cors_origins=["https://menu.example.com", "https://admin.example.com"],
    )
    with patch("menu_it.application.get_settings", return_value=fake_settings):
        app = create_application()

    cors_entries = [m for m in app.user_middleware if m.cls is CORSMiddleware]
    assert len(cors_entries) == 1
    allow_headers = cors_entries[0].kwargs["allow_headers"]
    assert "*" not in allow_headers
    assert "x-user-id" not in {h.lower() for h in allow_headers}
    assert "x-request-id" in {h.lower() for h in allow_headers}
    assert "x-organization-id" in {h.lower() for h in allow_headers}
