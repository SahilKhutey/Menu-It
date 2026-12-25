"""Business context switching and effective configuration resolution (P03-08, P03-09)."""

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus


class BusinessContextError(Exception):
    """Raised when an organization switch or context lookup is unauthorized."""


def resolve_effective_setting(
    key: str,
    *,
    organization_settings: dict[str, Any] | None = None,
    restaurant_settings: dict[str, Any] | None = None,
    branch_settings: dict[str, Any] | None = None,
    platform_default: Any = None,
) -> Any:
    """Resolve configuration value preserving explicit False, 0, and empty collections.

    Precedence: branch -> restaurant -> organization -> platform default.
    A key is treated as unset only when absent or explicitly None.
    """
    for layer in (branch_settings, restaurant_settings, organization_settings):
        if layer is not None and key in layer and layer[key] is not None:
            return layer[key]
    return platform_default


class BusinessContextService:
    """Manages multi-organization listing, switching, and scoped context hydration."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_user_organizations(self, user_id: UUID) -> list[dict[str, Any]]:
        """List active organizations where the user holds an active membership."""
        stmt = (
            select(Organization, OrganizationMembership)
            .join(
                OrganizationMembership,
                OrganizationMembership.organization_id == Organization.id,
            )
            .where(
                OrganizationMembership.user_id == user_id,
                OrganizationMembership.status == MembershipStatus.ACTIVE,
                Organization.status == OrganizationStatus.ACTIVE,
            )
            .order_by(Organization.name.asc())
        )
        res = await self.session.execute(stmt)
        return [
            {
                "id": str(org.id),
                "name": org.name,
                "slug": org.slug,
                "status": str(org.status.value),
                "role": str(membership.role.value),
                "currency_code": org.currency_code,
                "timezone": org.timezone,
            }
            for org, membership in res.all()
        ]

    async def switch_active_organization(
        self,
        *,
        user_id: UUID,
        organization_id: UUID,
    ) -> dict[str, Any]:
        """Validate active membership and return full scoped business context."""
        stmt = (
            select(Organization, OrganizationMembership)
            .join(
                OrganizationMembership,
                OrganizationMembership.organization_id == Organization.id,
            )
            .where(
                Organization.id == organization_id,
                OrganizationMembership.user_id == user_id,
                OrganizationMembership.status == MembershipStatus.ACTIVE,
                Organization.status == OrganizationStatus.ACTIVE,
            )
        )
        res = await self.session.execute(stmt)
        row = res.first()
        if not row:
            raise BusinessContextError(
                "Organization not found, inactive, or user lacks active membership."
            )

        org, membership = row

        rest_res = await self.session.execute(
            select(Restaurant)
            .where(
                Restaurant.organization_id == org.id,
                Restaurant.status != RestaurantStatus.ARCHIVED,
            )
            .order_by(Restaurant.name.asc())
        )
        restaurants = [
            {
                "id": str(r.id),
                "name": r.name,
                "slug": r.slug,
                "status": str(r.status.value),
            }
            for r in rest_res.scalars().all()
        ]

        branch_res = await self.session.execute(
            select(Branch)
            .where(
                Branch.organization_id == org.id,
                Branch.status != BranchStatus.ARCHIVED,
            )
            .order_by(Branch.name.asc())
        )
        branches = [
            {
                "id": str(b.id),
                "restaurant_id": str(b.restaurant_id),
                "name": b.name,
                "slug": b.slug,
                "status": str(b.status.value),
                "timezone": b.timezone,
            }
            for b in branch_res.scalars().all()
        ]

        return {
            "active_organization": {
                "id": str(org.id),
                "name": org.name,
                "slug": org.slug,
                "role": str(membership.role.value),
                "currency_code": org.currency_code,
                "timezone": org.timezone,
            },
            "available_restaurants": restaurants,
            "available_branches": branches,
            "permissions_version": 1,
        }
