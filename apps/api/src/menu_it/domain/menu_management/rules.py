"""Pure domain rules for Phase 05 Menu Management (pricing, variants, schedules, CSV)."""

import csv
import io
from dataclasses import dataclass
from datetime import date, datetime, time
from decimal import ROUND_HALF_UP, Decimal
from uuid import UUID
from zoneinfo import ZoneInfo


class MenuDomainError(Exception):
    """Base domain rule violation for menu management."""


def calculate_item_price_minor(
    *,
    base_price_minor: int,
    explicit_variant_price_minor: int | None = None,
    variant_adjustment_minor: int = 0,
    addon_adjustments_minor: list[int] | None = None,
    tax_rate_bps: int = 0,
    price_display_mode: str = "tax_exclusive",
) -> dict[str, int]:
    """Compute item pricing in integer minor currency units without binary floats."""
    if base_price_minor < 0 or variant_adjustment_minor < 0:
        raise MenuDomainError("Prices cannot be negative.")
    if explicit_variant_price_minor is not None and explicit_variant_price_minor < 0:
        raise MenuDomainError("Variant price cannot be negative.")

    addons = addon_adjustments_minor or []
    if any(a < 0 for a in addons):
        raise MenuDomainError("Add-on price adjustments cannot be negative.")

    unit_base = (
        explicit_variant_price_minor
        if explicit_variant_price_minor is not None
        else base_price_minor + variant_adjustment_minor
    )
    subtotal_minor = unit_base + sum(addons)

    if tax_rate_bps <= 0:
        return {
            "subtotal_minor": subtotal_minor,
            "tax_minor": 0,
            "total_minor": subtotal_minor,
        }

    rate = Decimal(tax_rate_bps) / Decimal(10_000)
    if price_display_mode == "tax_inclusive":
        pre_tax = int(
            (Decimal(subtotal_minor) / (Decimal(1) + rate)).quantize(
                Decimal("1"), rounding=ROUND_HALF_UP
            )
        )
        tax_minor = subtotal_minor - pre_tax
        return {
            "subtotal_minor": pre_tax,
            "tax_minor": tax_minor,
            "total_minor": subtotal_minor,
        }

    tax_minor = int((Decimal(subtotal_minor) * rate).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    return {
        "subtotal_minor": subtotal_minor,
        "tax_minor": tax_minor,
        "total_minor": subtotal_minor + tax_minor,
    }


def validate_selection_count(
    *,
    selection_type: str,
    is_required: bool,
    min_selections: int,
    max_selections: int,
    selected_option_ids: list[UUID],
    available_option_ids: set[UUID],
) -> None:
    """Enforce variant and add-on group selection rules."""
    if min_selections < 0 or max_selections < min_selections:
        raise MenuDomainError("Invalid min/max selection bounds.")

    for opt_id in selected_option_ids:
        if opt_id not in available_option_ids:
            raise MenuDomainError(f"Option '{opt_id}' is unavailable or invalid.")

    count = len(selected_option_ids)
    if selection_type == "single" and count > 1:
        raise MenuDomainError("Only one option may be selected for single-selection groups.")
    if is_required and count == 0:
        raise MenuDomainError("Selection is required for this option group.")
    if count < min_selections:
        raise MenuDomainError(f"At least {min_selections} selections are required.")
    if max_selections > 0 and count > max_selections:
        raise MenuDomainError(f"At most {max_selections} selections are permitted.")


def detect_category_cycle(
    category_id: UUID,
    target_parent_id: UUID | None,
    parent_map: dict[UUID, UUID | None],
) -> None:
    """Reject self-parenting or cycles when moving/creating a category."""
    if target_parent_id is None:
        return
    if target_parent_id == category_id:
        raise MenuDomainError("A category cannot be its own parent.")

    visited: set[UUID] = {category_id}
    cursor: UUID | None = target_parent_id
    while cursor is not None:
        if cursor in visited:
            raise MenuDomainError("Circular category hierarchy detected.")
        visited.add(cursor)
        cursor = parent_map.get(cursor)


@dataclass(frozen=True)
class SchedulePeriodSpec:
    day_of_week: int  # 0=Monday .. 6=Sunday
    start_time: time
    end_time: time
    is_active: bool = True


@dataclass(frozen=True)
class ScheduleExceptionSpec:
    exception_date: date
    is_closed: bool
    start_time: time | None = None
    end_time: time | None = None


def is_menu_schedule_active(
    *,
    periods: list[SchedulePeriodSpec],
    exceptions: list[ScheduleExceptionSpec] | None = None,
    at_dt: datetime,
    timezone_str: str = "UTC",
) -> bool:
    """Evaluate timezone-aware menu schedule including overnight periods and date exceptions."""
    if not periods and not exceptions:
        return True

    tz = ZoneInfo(timezone_str)
    local_dt = at_dt.astimezone(tz) if at_dt.tzinfo else at_dt.replace(tzinfo=tz)
    local_date = local_dt.date()
    local_time = local_dt.time()

    for exc in exceptions or []:
        if exc.exception_date == local_date:
            if exc.is_closed:
                return False
            if exc.start_time and exc.end_time:
                return exc.start_time <= local_time <= exc.end_time

    weekday = local_dt.weekday()
    prev_weekday = (weekday - 1) % 7

    for p in periods:
        if not p.is_active:
            continue
        if p.start_time <= p.end_time:
            if p.day_of_week == weekday and p.start_time <= local_time <= p.end_time:
                return True
        else:
            # Overnight period (e.g. 18:00 -> 02:00)
            if p.day_of_week == weekday and local_time >= p.start_time:
                return True
            if p.day_of_week == prev_weekday and local_time <= p.end_time:
                return True

    return False


def resolve_product_availability(
    *,
    lifecycle_status: str,
    manual_availability: str,
    stock_mode: str,
    stock_quantity: int | None,
    schedule_active: bool = True,
) -> bool:
    """Compute effective customer-facing availability without conflating distinct states."""
    if lifecycle_status.lower() != "active":
        return False
    if manual_availability.lower() in {"unavailable", "sold_out", "out_of_stock", "paused"}:
        return False
    if stock_mode.lower() == "tracked" and (stock_quantity is None or stock_quantity <= 0):
        return False
    return schedule_active


def sanitize_csv_cell(value: object) -> str:
    """Neutralize spreadsheet formula injection in exported CSV cells."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


def parse_menu_csv(csv_text: str, max_rows: int = 1000) -> dict[str, object]:
    """Parse and validate bulk menu import CSV rows with row-level error reporting."""
    reader = csv.DictReader(io.StringIO(csv_text))
    required_cols = {"category_name", "product_name", "price", "currency"}
    fieldnames = set(reader.fieldnames or [])
    missing_cols = sorted(required_cols - fieldnames)
    if missing_cols:
        return {
            "total_rows": 0,
            "valid_rows": [],
            "errors": [{"row": 0, "error": f"Missing required columns: {', '.join(missing_cols)}"}],
        }

    valid_rows: list[dict[str, object]] = []
    errors: list[dict[str, object]] = []

    for idx, row in enumerate(reader, start=1):
        if idx > max_rows:
            errors.append({"row": idx, "error": f"Row limit ({max_rows}) exceeded."})
            break

        cat = (row.get("category_name") or "").strip()
        name = (row.get("product_name") or "").strip()
        currency = (row.get("currency") or "").strip().upper()
        price_raw = (row.get("price") or "").strip()

        if not cat or not name:
            errors.append({"row": idx, "error": "category_name and product_name are required."})
            continue
        if len(currency) != 3:
            errors.append({"row": idx, "error": f"Invalid currency '{currency}'."})
            continue
        try:
            price_dec = Decimal(price_raw)
            if price_dec < 0:
                raise ValueError("Negative price")
            price_minor = int((price_dec * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))
        except Exception:
            errors.append({"row": idx, "error": f"Invalid price '{price_raw}'."})
            continue

        valid_rows.append(
            {
                "category_name": cat,
                "product_name": name,
                "description": (row.get("description") or "").strip() or None,
                "base_price_minor": price_minor,
                "currency_code": currency,
                "sku": (row.get("sku") or "").strip() or None,
                "status": (row.get("status") or "ACTIVE").strip().upper(),
            }
        )

    return {"total_rows": len(valid_rows) + len(errors), "valid_rows": valid_rows, "errors": errors}
