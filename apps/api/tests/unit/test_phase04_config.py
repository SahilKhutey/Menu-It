"""Unit tests for Phase 04 menu appearance, localization, and WCAG contrast checks."""

import pytest
from pydantic import ValidationError

from menu_it.domain.restaurant_configuration.phase04_config import (
    LocalizationConfig,
    MenuAppearanceConfig,
    MenuLayoutTemplate,
    TextDirection,
    check_wcag_contrast,
)


def test_menu_appearance_validation() -> None:
    cfg = MenuAppearanceConfig(
        layout=MenuLayoutTemplate.EDITORIAL,
        columns_mobile=1,
        columns_tablet=2,
        columns_desktop=3,
    )
    assert cfg.layout == MenuLayoutTemplate.EDITORIAL

    with pytest.raises(ValidationError):
        MenuAppearanceConfig(columns_desktop=10)


def test_localization_validation() -> None:
    loc = LocalizationConfig(
        default_language="hi",
        supported_languages=["en", "hi"],
        locale="hi-IN",
        currency="inr",
        timezone="Asia/Kolkata",
        direction=TextDirection.LTR,
    )
    assert loc.currency == "INR"
    assert loc.timezone == "Asia/Kolkata"

    with pytest.raises(ValidationError):
        LocalizationConfig(timezone="Invalid/Zone")

    with pytest.raises(ValidationError):
        LocalizationConfig(currency="XYZ")


def test_wcag_contrast_checker() -> None:
    good = check_wcag_contrast("#171717", "#FFFFFF")
    assert good["passes_aa_normal"] is True

    poor = check_wcag_contrast("#CCCCCC", "#FFFFFF")
    assert poor["passes_aa_normal"] is False
