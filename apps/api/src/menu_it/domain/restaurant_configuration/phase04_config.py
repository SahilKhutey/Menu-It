"""Phase 04 domain configuration schemas, supported registries, and WCAG contrast checks."""

import enum
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, Field, field_validator

SUPPORTED_FONTS: tuple[str, ...] = (
    "Inter",
    "Lora",
    "Poppins",
    "Roboto",
    "Playfair Display",
)

SUPPORTED_LOCALES: tuple[dict[str, str], ...] = (
    {"code": "en-IN", "label": "English (India)"},
    {"code": "hi-IN", "label": "Hindi (India)"},
    {"code": "en-US", "label": "English (United States)"},
    {"code": "en-GB", "label": "English (United Kingdom)"},
    {"code": "ar-AE", "label": "Arabic (UAE)"},
)

SUPPORTED_CURRENCIES: tuple[dict[str, str], ...] = (
    {"code": "INR", "symbol": "₹", "name": "Indian Rupee"},
    {"code": "USD", "symbol": "$", "name": "US Dollar"},
    {"code": "EUR", "symbol": "€", "name": "Euro"},
    {"code": "GBP", "symbol": "£", "name": "British Pound"},
    {"code": "AED", "symbol": "د.إ", "name": "UAE Dirham"},
)

SUPPORTED_TIMEZONES: tuple[str, ...] = (
    "Asia/Kolkata",
    "UTC",
    "America/New_York",
    "America/Los_Angeles",
    "Europe/London",
    "Europe/Berlin",
    "Asia/Dubai",
    "Asia/Singapore",
)


class MenuLayoutTemplate(str, enum.Enum):
    GRID = "grid"
    LIST = "list"
    EDITORIAL = "editorial"
    CATEGORY_TABS = "category_tabs"
    COMPACT = "compact"
    FEATURED = "featured"


class TextDirection(str, enum.Enum):
    LTR = "ltr"
    RTL = "rtl"


class MenuAppearanceConfig(BaseModel):
    """Validated menu presentation and card layout configuration (P04-06)."""

    layout: MenuLayoutTemplate = MenuLayoutTemplate.GRID
    columns_mobile: int = Field(default=1, ge=1, le=2)
    columns_tablet: int = Field(default=2, ge=1, le=3)
    columns_desktop: int = Field(default=3, ge=1, le=4)
    show_item_images: bool = True
    show_item_descriptions: bool = True
    show_prices: bool = True
    show_dietary_labels: bool = True
    show_category_images: bool = False
    image_ratio: str = Field(default="4:3", pattern=r"^(1:1|4:3|16:9)$")
    card_style: str = Field(default="rounded", pattern=r"^(flat|rounded|elevated)$")
    price_alignment: str = Field(default="right", pattern=r"^(left|right)$")
    category_navigation: str = Field(default="sticky", pattern=r"^(sticky|tabs|none)$")


class LocalizationConfig(BaseModel):
    """Validated restaurant localization settings (P04-09)."""

    default_language: str = Field(default="en", min_length=2, max_length=10)
    supported_languages: list[str] = Field(default_factory=lambda: ["en"])
    locale: str = Field(default="en-IN", min_length=2, max_length=16)
    currency: str = Field(default="INR", min_length=3, max_length=3)
    timezone: str = Field(default="Asia/Kolkata", min_length=1, max_length=64)
    direction: TextDirection = TextDirection.LTR

    @field_validator("currency")
    @classmethod
    def validate_currency(cls, v: str) -> str:
        code = v.strip().upper()
        allowed = {c["code"] for c in SUPPORTED_CURRENCIES}
        if code not in allowed:
            raise ValueError(f"Unsupported currency '{code}'.")
        return code

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, v: str) -> str:
        tz = v.strip()
        try:
            ZoneInfo(tz)
        except ZoneInfoNotFoundError as exc:
            raise ValueError(f"Invalid IANA timezone '{tz}'.") from exc
        return tz


def _hex_to_luminance(hex_color: str) -> float:
    cleaned = hex_color.lstrip("#")
    if len(cleaned) != 6:
        raise ValueError(f"Invalid hex color '{hex_color}'.")
    r, g, b = (int(cleaned[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def channel(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def check_wcag_contrast(fg_hex: str, bg_hex: str) -> dict[str, object]:
    """Compute WCAG 2.2 contrast ratio and AA compliance flags."""
    l1 = _hex_to_luminance(fg_hex)
    l2 = _hex_to_luminance(bg_hex)
    lighter, darker = max(l1, l2), min(l1, l2)
    ratio = round((lighter + 0.05) / (darker + 0.05), 2)
    return {
        "ratio": ratio,
        "passes_aa_normal": ratio >= 4.5,
        "passes_aa_large": ratio >= 3.0,
    }
