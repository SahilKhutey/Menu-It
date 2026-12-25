"""Unit tests for Phase 05 Menu Management domain rules (P05-05..P05-13)."""

import uuid
from datetime import date, datetime, time

import pytest

from menu_it.domain.menu_management.rules import (
    MenuDomainError,
    ScheduleExceptionSpec,
    SchedulePeriodSpec,
    calculate_item_price_minor,
    detect_category_cycle,
    is_menu_schedule_active,
    parse_menu_csv,
    resolve_product_availability,
    sanitize_csv_cell,
    validate_selection_count,
)


def test_pricing_minor_units_and_tax_modes() -> None:
    # Paneer Tikka: 249.00 + 40.00 + 30.00 = 319.00 (31900 paise), 5% tax exclusive
    res_excl = calculate_item_price_minor(
        base_price_minor=24900,
        addon_adjustments_minor=[4000, 3000],
        tax_rate_bps=500,
        price_display_mode="tax_exclusive",
    )
    assert res_excl["subtotal_minor"] == 31900
    assert res_excl["tax_minor"] == 1595
    assert res_excl["total_minor"] == 33495

    # Explicit variant price replaces base price
    res_var = calculate_item_price_minor(
        base_price_minor=9900,
        explicit_variant_price_minor=13900,
        tax_rate_bps=0,
    )
    assert res_var["total_minor"] == 13900

    with pytest.raises(MenuDomainError):
        calculate_item_price_minor(base_price_minor=-100)


def test_variant_and_addon_selection_rules() -> None:
    o1, o2, o3 = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    available = {o1, o2}

    validate_selection_count(
        selection_type="single",
        is_required=True,
        min_selections=1,
        max_selections=1,
        selected_option_ids=[o1],
        available_option_ids=available,
    )

    with pytest.raises(MenuDomainError):
        validate_selection_count(
            selection_type="single",
            is_required=True,
            min_selections=1,
            max_selections=1,
            selected_option_ids=[o1, o2],
            available_option_ids=available,
        )

    with pytest.raises(MenuDomainError):
        validate_selection_count(
            selection_type="multiple",
            is_required=False,
            min_selections=0,
            max_selections=2,
            selected_option_ids=[o3],
            available_option_ids=available,
        )


def test_category_cycle_detection() -> None:
    c1, c2, c3 = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    parent_map = {c1: None, c2: c1, c3: c2}

    with pytest.raises(MenuDomainError):
        detect_category_cycle(c1, c1, parent_map)

    with pytest.raises(MenuDomainError):
        detect_category_cycle(c1, c3, parent_map)

    detect_category_cycle(c3, None, parent_map)


def test_schedule_overnight_and_exceptions() -> None:
    periods = [
        SchedulePeriodSpec(
            day_of_week=4,  # Friday 18:00 -> Saturday 02:00
            start_time=time(18, 0),
            end_time=time(2, 0),
        )
    ]
    exceptions = [
        ScheduleExceptionSpec(exception_date=date(2026, 12, 25), is_closed=True),
    ]

    # Saturday 01:00 UTC falls inside Friday overnight shift
    assert (
        is_menu_schedule_active(
            periods=periods,
            exceptions=exceptions,
            at_dt=datetime(2026, 11, 28, 1, 0),
            timezone_str="UTC",
        )
        is True
    )

    # Holiday exception overrides schedule
    assert (
        is_menu_schedule_active(
            periods=periods,
            exceptions=exceptions,
            at_dt=datetime(2026, 12, 25, 20, 0),
            timezone_str="UTC",
        )
        is False
    )


def test_effective_availability_resolution() -> None:
    assert (
        resolve_product_availability(
            lifecycle_status="ACTIVE",
            manual_availability="SOLD_OUT",
            stock_mode="UNTRACKED",
            stock_quantity=None,
            schedule_active=True,
        )
        is False
    )
    assert (
        resolve_product_availability(
            lifecycle_status="ACTIVE",
            manual_availability="OUT_OF_STOCK",
            stock_mode="UNTRACKED",
            stock_quantity=None,
            schedule_active=True,
        )
        is False
    )
    assert (
        resolve_product_availability(
            lifecycle_status="ACTIVE",
            manual_availability="AVAILABLE",
            stock_mode="TRACKED",
            stock_quantity=0,
            schedule_active=True,
        )
        is False
    )
    assert (
        resolve_product_availability(
            lifecycle_status="ACTIVE",
            manual_availability="AVAILABLE",
            stock_mode="UNTRACKED",
            stock_quantity=None,
            schedule_active=True,
        )
        is True
    )


def test_csv_formula_sanitization_and_parsing() -> None:
    assert sanitize_csv_cell("=CMD()") == "'=CMD()"
    assert sanitize_csv_cell("+1+1") == "'+1+1"
    assert sanitize_csv_cell("Paneer Tikka") == "Paneer Tikka"

    csv_text = (
        "category_name,product_name,description,price,currency,sku,status\n"
        "Starters,Paneer Tikka,Grilled paneer,249.00,INR,START-002,ACTIVE\n"
        "Starters,,Missing name,100.00,INR,START-003,ACTIVE\n"
    )
    parsed = parse_menu_csv(csv_text)
    assert parsed["total_rows"] == 2
    assert len(parsed["valid_rows"]) == 1
    assert parsed["valid_rows"][0]["base_price_minor"] == 24900
    assert len(parsed["errors"]) == 1
