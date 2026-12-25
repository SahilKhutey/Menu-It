"""Phase 06 Digital Menu & Publishing Engine unit tests."""

from __future__ import annotations

from datetime import UTC, datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from menu_it.database.models.organization import OrganizationStatus
from menu_it.database.models.restaurant import RestaurantStatus
from menu_it.domain.publishing.rules import (
    PublishingDomainError,
    build_canonical_public_url,
    generate_qr_code_token,
    generate_qr_png,
    generate_qr_svg,
    generate_verification_token,
    normalize_domain,
    validate_table_number,
)
from menu_it.platform.cache.service import CacheService
from menu_it.services.publishing import PublishingService, invalidate_public_storefront_cache


def test_normalize_domain_accepts_valid_fqdn_and_strips_scheme() -> None:
    assert normalize_domain("HTTPS://Menu.Bistro.COM/") == "menu.bistro.com"
    assert normalize_domain("bistro.example.org:8443") == "bistro.example.org"


def test_normalize_domain_rejects_invalid_and_reserved_domains() -> None:
    with pytest.raises(PublishingDomainError):
        normalize_domain("localhost")
    with pytest.raises(PublishingDomainError):
        normalize_domain("menu-it.com")
    with pytest.raises(PublishingDomainError):
        normalize_domain("not a domain")


def test_build_canonical_public_url_with_branch_table_and_qr() -> None:
    url = build_canonical_public_url(
        "https://menu-it.com/",
        "SpiceGarden",
        branch_slug="Downtown",
        table_number="T-12",
        qr_code="abc123",
    )
    assert url.startswith("https://menu-it.com/r/spicegarden?")
    assert "branch=downtown" in url
    assert "table=T-12" in url
    assert "qr=abc123" in url


def test_validate_table_number() -> None:
    assert validate_table_number(" T-12 ") == "T-12"
    assert validate_table_number("   ") is None
    with pytest.raises(PublishingDomainError):
        validate_table_number("table with spaces!")


def test_generate_qr_svg_returns_valid_svg() -> None:
    svg = generate_qr_svg("https://menu-it.com/r/spice-garden")
    assert "<svg" in svg
    assert "</svg>" in svg


def test_generate_qr_png_returns_valid_png_signature() -> None:
    png = generate_qr_png("https://menu-it.com/r/spice-garden")
    assert png.startswith(b"\x89PNG\r\n\x1a\n")
    assert len(png) > 100


def test_tokens_are_unique_and_non_empty() -> None:
    tok1 = generate_verification_token()
    tok2 = generate_verification_token()
    assert tok1.startswith("menu-it-verify=")
    assert tok1 != tok2

    q1 = generate_qr_code_token()
    q2 = generate_qr_code_token()
    assert len(q1) >= 6
    assert q1 != q2


@pytest.mark.asyncio
async def test_public_cache_invalidation_clears_storefront_keys() -> None:
    class _MemoryBackend:
        def __init__(self) -> None:
            self.store: dict[str, bytes | str] = {}

        async def get(self, key: str) -> bytes | str | None:
            return self.store.get(key)

        async def set(self, key: str, value: bytes | str, ttl_seconds: int = 300) -> None:
            self.store[key] = value

        async def delete(self, key: str) -> None:
            self.store.pop(key, None)

        async def delete_pattern(self, pattern: str) -> int:
            prefix = pattern.rstrip("*")
            keys = [k for k in self.store if k.startswith(prefix)]
            for k in keys:
                self.store.pop(k, None)
            return len(keys)

        async def exists(self, key: str) -> bool:
            return key in self.store

    cache = CacheService(_MemoryBackend(), enabled=True)
    await cache.set_json("menu-it:v1:public:storefront:spice-garden_default", {"ok": True})
    await cache.set_json("menu-it:v1:public:storefront:spice-garden_downtown", {"ok": True})
    await invalidate_public_storefront_cache(cache, "Spice-Garden")
    assert await cache.get_json("menu-it:v1:public:storefront:spice-garden_default") is None
    assert await cache.get_json("menu-it:v1:public:storefront:spice-garden_downtown") is None


@pytest.mark.asyncio
async def test_publishing_service_qr_and_domain_workflows() -> None:
    org_id = uuid4()
    rest_id = uuid4()
    user_id = uuid4()

    session = AsyncMock()
    session.add = MagicMock()
    session.flush = AsyncMock()

    svc = PublishingService(session)
    svc._require_restaurant = AsyncMock(
        return_value=SimpleNamespace(
            id=rest_id,
            organization_id=org_id,
            name="Spice Garden",
            slug="spice-garden",
            status=RestaurantStatus.ACTIVE,
        )
    )
    svc._get_effective_public_slug = AsyncMock(return_value="spice-garden")

    qr = await svc.create_qr_code(
        organization_id=org_id,
        restaurant_id=rest_id,
        actor_user_id=user_id,
        label="Table 5",
        target_type="table",
        table_number="T5",
    )
    assert qr.label == "Table 5"
    assert qr.table_number == "T5"
    assert "/r/spice-garden?" in qr.target_url
    assert f"qr={qr.code}" in qr.target_url

    # Domain registration & verification
    existing_res = MagicMock()
    existing_res.scalar_one_or_none.return_value = None
    session.execute = AsyncMock(return_value=existing_res)

    dom = await svc.register_custom_domain(
        organization_id=org_id,
        restaurant_id=rest_id,
        domain="menu.spicegarden.example",
    )
    assert dom.domain == "menu.spicegarden.example"
    assert dom.status == "pending_verification"

    dom.id = uuid4()
    dom_res = MagicMock()
    dom_res.scalar_one_or_none.return_value = dom
    session.execute = AsyncMock(return_value=dom_res)

    verified = await svc.verify_custom_domain(
        organization_id=org_id,
        restaurant_id=rest_id,
        domain_id=dom.id,
        txt_records=[dom.verification_token],
    )
    assert verified.status == "active"
    assert verified.verified_at is not None
    assert isinstance(verified.last_checked_at, datetime)
    assert OrganizationStatus.ACTIVE == "active"
    assert UTC is not None

    qr.id = uuid4()
    qr_res = MagicMock()
    qr_res.scalar_one_or_none.return_value = qr
    session.execute = AsyncMock(return_value=qr_res)
    png_bytes = await svc.get_qr_png(org_id, rest_id, qr.id)
    assert png_bytes.startswith(b"\x89PNG\r\n\x1a\n")
