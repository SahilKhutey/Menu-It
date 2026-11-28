"""Unit tests for Phase 03 business configuration resolver and entitlement limits (P03-08, P03-11)."""

from menu_it.services.business_context_service import resolve_effective_setting
from menu_it.services.entitlement_service import PlanLimits


def test_resolve_effective_setting_precedence_and_explicit_false() -> None:
    org_cfg = {"allow_pickup": True, "prep_minutes": 15, "tags": ["halal"]}
    rest_cfg = {"allow_pickup": False, "prep_minutes": 0}
    branch_cfg = {"allow_pickup": None, "tags": []}

    # Explicit False on restaurant is preserved over organization True
    assert (
        resolve_effective_setting(
            "allow_pickup",
            organization_settings=org_cfg,
            restaurant_settings=rest_cfg,
            branch_settings=branch_cfg,
            platform_default=True,
        )
        is False
    )

    # Explicit 0 on restaurant is preserved over organization 15
    assert (
        resolve_effective_setting(
            "prep_minutes",
            organization_settings=org_cfg,
            restaurant_settings=rest_cfg,
            branch_settings=branch_cfg,
            platform_default=10,
        )
        == 0
    )

    # Explicit empty list on branch is preserved
    assert (
        resolve_effective_setting(
            "tags",
            organization_settings=org_cfg,
            restaurant_settings=rest_cfg,
            branch_settings=branch_cfg,
            platform_default=["default"],
        )
        == []
    )

    # Unset key falls back to platform default
    assert (
        resolve_effective_setting(
            "unknown_key",
            organization_settings=org_cfg,
            restaurant_settings=rest_cfg,
            branch_settings=branch_cfg,
            platform_default="fallback",
        )
        == "fallback"
    )


def test_plan_limits_defaults() -> None:
    limits = PlanLimits()
    assert limits.max_restaurants == 25
    assert limits.max_branches_per_restaurant == 100
    assert limits.max_active_staff == 250
