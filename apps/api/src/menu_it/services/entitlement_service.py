"""Subscription entitlement and account-status enforcement service (P03-11)."""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.settings import OrganizationSettings


class EntitlementError(Exception):
    """Base error for entitlement and account status restrictions."""


class AccountSuspendedError(EntitlementError):
    """Raised when an organization is suspended, offboarding, or deactivated."""


class EntitlementLimitExceededError(EntitlementError):
    """Raised when an organization has reached its plan entitlement limit."""


@dataclass(frozen=True)
class PlanLimits:
    """Configurable per-organization entitlement limits."""

    max_restaurants: int = 25
    max_branches_per_restaurant: int = 100
    max_active_staff: int = 250


class EntitlementService:
    """Checks organization lifecycle eligibility and plan entitlement limits."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _get_limits(self, organization_id: UUID) -> PlanLimits:
        res = await self.session.execute(
            select(OrganizationSettings).where(
                OrganizationSettings.organization_id == organization_id
            )
        )
        settings = res.scalar_one_or_none()
        payload = settings.settings_payload if settings else {}
        limits = payload.get("entitlements", {}) if isinstance(payload, dict) else {}
        return PlanLimits(
            max_restaurants=int(limits.get("max_restaurants", 25)),
            max_branches_per_restaurant=int(limits.get("max_branches_per_restaurant", 100)),
            max_active_staff=int(limits.get("max_active_staff", 250)),
        )

    async def check(
        self,
        *,
        organization_id: UUID,
        entitlement: str,
        requested_quantity: int = 1,
        restaurant_id: UUID | None = None,
    ) -> bool:
        """Verify organization is active and within configured entitlement limits."""
        org = await self.session.get(Organization, organization_id)
        if not org or org.status != OrganizationStatus.ACTIVE:
            raise AccountSuspendedError(
                "Organization is not active and cannot perform restricted write operations."
            )

        limits = await self._get_limits(organization_id)

        if entitlement == "restaurants.create":
            count_res = await self.session.execute(
                select(func.count(Restaurant.id)).where(
                    Restaurant.organization_id == organization_id,
                    Restaurant.status != RestaurantStatus.ARCHIVED,
                )
            )
            current = int(count_res.scalar_one() or 0)
            if current + requested_quantity > limits.max_restaurants:
                raise EntitlementLimitExceededError(
                    f"Restaurant limit ({limits.max_restaurants}) reached."
                )

        elif entitlement == "branches.create" and restaurant_id is not None:
            count_res = await self.session.execute(
                select(func.count(Branch.id)).where(
                    Branch.organization_id == organization_id,
                    Branch.restaurant_id == restaurant_id,
                    Branch.status != BranchStatus.ARCHIVED,
                )
            )
            current = int(count_res.scalar_one() or 0)
            if current + requested_quantity > limits.max_branches_per_restaurant:
                raise EntitlementLimitExceededError(
                    f"Branch limit ({limits.max_branches_per_restaurant}) reached."
                )

        elif entitlement == "staff.invite":
            count_res = await self.session.execute(
                select(func.count(OrganizationMembership.id)).where(
                    OrganizationMembership.organization_id == organization_id,
                    OrganizationMembership.status == MembershipStatus.ACTIVE,
                )
            )
            current = int(count_res.scalar_one() or 0)
            if current + requested_quantity > limits.max_active_staff:
                raise EntitlementLimitExceededError(
                    f"Active staff limit ({limits.max_active_staff}) reached."
                )

        return True
