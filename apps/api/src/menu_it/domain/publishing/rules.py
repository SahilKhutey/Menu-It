"""Pure domain rules for Phase 06 Digital Menu & Publishing Engine."""

from __future__ import annotations

import io
import re
import secrets
from enum import StrEnum
from urllib.parse import urlencode

import qrcode
import qrcode.image.svg


class PublicTemplateId(StrEnum):
    CLASSIC = "classic"
    MODERN = "modern"
    GRID = "grid"
    BISTRO = "bistro"
    MINIMAL = "minimal"


class QRTargetType(StrEnum):
    RESTAURANT = "restaurant"
    BRANCH = "branch"
    TABLE = "table"


class CustomDomainStatus(StrEnum):
    PENDING_VERIFICATION = "pending_verification"
    VERIFIED = "verified"
    ACTIVE = "active"
    FAILED = "failed"
    DISABLED = "disabled"


class AnalyticsEventType(StrEnum):
    MENU_VIEW = "menu_view"
    QR_SCAN = "qr_scan"
    ITEM_VIEW = "item_view"
    SEARCH_QUERY = "search_query"


SUPPORTED_PUBLIC_TEMPLATES: tuple[str, ...] = tuple(t.value for t in PublicTemplateId)

_DOMAIN_RE = re.compile(r"^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")
_TABLE_RE = re.compile(r"^[A-Za-z0-9_-]{1,40}$")


class PublishingDomainError(ValueError):
    """Raised when a publishing, QR, or custom domain invariant fails."""


def normalize_domain(raw_domain: str) -> str:
    """Normalize and validate a custom domain FQDN."""
    cleaned = raw_domain.strip().lower()
    if "://" in cleaned:
        cleaned = cleaned.split("://", 1)[1]
    cleaned = cleaned.split("/", 1)[0].split(":", 1)[0].rstrip(".")
    if not cleaned or not _DOMAIN_RE.match(cleaned):
        raise PublishingDomainError(f"Invalid custom domain '{raw_domain}'.")
    if cleaned in {"localhost", "menu-it.com", "www.menu-it.com"} or cleaned.endswith(".local"):
        raise PublishingDomainError(f"Domain '{cleaned}' cannot be registered as a custom domain.")
    return cleaned


def generate_verification_token() -> str:
    """Generate a deterministic-prefix DNS TXT verification token."""
    return f"menu-it-verify={secrets.token_urlsafe(24)}"


def generate_qr_code_token() -> str:
    """Generate a URL-safe unique short token for a QR code."""
    return secrets.token_urlsafe(8).replace("-", "").replace("_", "")[:10].lower()


def validate_table_number(table_number: str | None) -> str | None:
    if table_number is None:
        return None
    cleaned = table_number.strip()
    if not cleaned:
        return None
    if not _TABLE_RE.match(cleaned):
        raise PublishingDomainError(
            "Table number must be 1-40 characters (letters, digits, '-' or '_')."
        )
    return cleaned


def build_canonical_public_url(
    base_url: str,
    restaurant_slug: str,
    *,
    branch_slug: str | None = None,
    table_number: str | None = None,
    qr_code: str | None = None,
) -> str:
    """Build canonical /r/{slug} public URL with optional branch, table, and qr query params."""
    clean_base = base_url.rstrip("/")
    clean_slug = restaurant_slug.strip().lower()
    path = f"{clean_base}/r/{clean_slug}"
    params: dict[str, str] = {}
    if branch_slug:
        params["branch"] = branch_slug.strip().lower()
    if table_number:
        params["table"] = table_number.strip()
    if qr_code:
        params["qr"] = qr_code.strip()
    if not params:
        return path
    return f"{path}?{urlencode(params)}"


def _build_qr_code(target_url: str, *, box_size: int = 10, border: int = 2) -> qrcode.QRCode:
    if not target_url.strip():
        raise PublishingDomainError("Target URL is required to generate a QR code.")
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=max(4, min(box_size, 20)),
        border=max(1, min(border, 6)),
    )
    qr.add_data(target_url)
    qr.make(fit=True)
    return qr


def generate_qr_svg(target_url: str, *, box_size: int = 10, border: int = 2) -> str:
    """Render a scannable SVG QR code string for the given URL."""
    qr = _build_qr_code(target_url, box_size=box_size, border=border)
    img = qr.make_image(image_factory=qrcode.image.svg.SvgPathImage)
    buffer = io.BytesIO()
    img.save(buffer)
    return buffer.getvalue().decode("utf-8")


def generate_qr_png(target_url: str, *, box_size: int = 10, border: int = 2) -> bytes:
    """Render a scannable high-contrast PNG QR code image for print and download."""
    qr = _build_qr_code(target_url, box_size=box_size, border=border)
    img = qr.make_image(fill_color="black", back_color="white")
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return buffer.getvalue()
