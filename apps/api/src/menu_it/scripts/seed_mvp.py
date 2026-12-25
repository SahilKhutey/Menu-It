"""Idempotent MVP seed script for bootstrapping a working Menu-It pilot restaurant."""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import uuid
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.core.config import settings
from menu_it.credentials.hashing import hash_password
from menu_it.database.models.branch import Branch, BranchStatus
from menu_it.database.models.credential import UserCredential
from menu_it.database.models.menu import Menu, MenuCategory, MenuProduct, MenuVersion
from menu_it.database.models.organization import Organization, OrganizationStatus
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.platform import (
    PlatformMembership,
    PlatformMembershipStatus,
    PlatformRole,
)
from menu_it.database.models.publishing import RestaurantQRCode
from menu_it.database.models.restaurant import Restaurant, RestaurantStatus
from menu_it.database.models.restaurant_configuration import (
    RestaurantPublication,
    RestaurantServiceConfiguration,
)
from menu_it.database.models.user import User, UserStatus
from menu_it.database.session import AsyncSessionFactory
from menu_it.domain.restaurant_configuration import ServiceType
from menu_it.services.restaurant_publication import RestaurantPublicationService


async def seed_mvp(session: AsyncSession, owner_password: str | None = None) -> dict[str, str]:
    """Seed an idempotent pilot organization, restaurant, branch, published menu, and QR code.

    Refuses to run when ``APP_ENV=production`` unless ``ALLOW_DEMO_SEED=1`` is explicitly set,
    and requires explicit ``MVP_OWNER_PASSWORD`` / ``MVP_ADMIN_PASSWORD`` outside local dev/test
    environments (never falls back to hardcoded demo credentials in staging/production).
    """
    app_env = settings.app_env.lower()
    if app_env == "production" and os.environ.get("ALLOW_DEMO_SEED") != "1":
        raise RuntimeError(
            "Refusing to run demo seed_mvp in production. "
            "Set ALLOW_DEMO_SEED=1 along with explicit MVP_OWNER_PASSWORD and "
            "MVP_ADMIN_PASSWORD to override."
        )

    is_local_env = app_env in {"development", "dev", "local", "test"}
    owner_email = os.environ.get("MVP_OWNER_EMAIL", "pilot-owner@menuit.dev").lower()
    resolved_owner_password = owner_password or os.environ.get("MVP_OWNER_PASSWORD")
    if not resolved_owner_password:
        if not is_local_env:
            raise RuntimeError(
                f"MVP_OWNER_PASSWORD is required when running seed_mvp in APP_ENV={app_env!r}."
            )
        resolved_owner_password = "PilotPass123!"
    password = resolved_owner_password

    admin_email = os.environ.get("MVP_ADMIN_EMAIL", "platform-admin@menuit.dev").lower()
    resolved_admin_password = os.environ.get("MVP_ADMIN_PASSWORD")
    if not resolved_admin_password:
        if not is_local_env:
            raise RuntimeError(
                f"MVP_ADMIN_PASSWORD is required when running seed_mvp in APP_ENV={app_env!r}."
            )
        resolved_admin_password = "AdminPass123!"
    admin_password = resolved_admin_password

    owner = (
        await session.execute(select(User).where(User.normalized_email == owner_email))
    ).scalar_one_or_none()
    if owner is None:
        owner = User(
            id=uuid.uuid4(),
            email=owner_email,
            normalized_email=owner_email,
            display_name="Pilot Owner",
            email_verified=True,
            status=UserStatus.ACTIVE,
        )
        session.add(owner)
        await session.flush()
        session.add(UserCredential(user_id=owner.id, password_hash=hash_password(password)))

    org_slug = "pilot-hospitality"
    org = (
        await session.execute(select(Organization).where(Organization.slug == org_slug))
    ).scalar_one_or_none()
    if org is None:
        org = Organization(
            id=uuid.uuid4(),
            name="Pilot Hospitality",
            slug=org_slug,
            status=OrganizationStatus.ACTIVE,
        )
        session.add(org)
        await session.flush()

    membership = (
        await session.execute(
            select(OrganizationMembership).where(
                OrganizationMembership.organization_id == org.id,
                OrganizationMembership.user_id == owner.id,
            )
        )
    ).scalar_one_or_none()
    if membership is None:
        session.add(
            OrganizationMembership(
                organization_id=org.id,
                user_id=owner.id,
                role=OrganizationRole.OWNER,
                status=MembershipStatus.ACTIVE,
            )
        )

    rest_slug = "pilot-bistro"
    restaurant = (
        await session.execute(select(Restaurant).where(Restaurant.slug == rest_slug))
    ).scalar_one_or_none()
    if restaurant is None:
        restaurant = Restaurant(
            id=uuid.uuid4(),
            organization_id=org.id,
            name="Pilot Bistro",
            slug=rest_slug,
            status=RestaurantStatus.ACTIVE,
        )
        session.add(restaurant)
        await session.flush()

    existing_services = (
        (
            await session.execute(
                select(RestaurantServiceConfiguration).where(
                    RestaurantServiceConfiguration.organization_id == org.id,
                    RestaurantServiceConfiguration.restaurant_id == restaurant.id,
                )
            )
        )
        .scalars()
        .all()
    )
    if not existing_services:
        session.add_all(
            [
                RestaurantServiceConfiguration(
                    organization_id=org.id,
                    restaurant_id=restaurant.id,
                    service_type=ServiceType.DINE_IN.value,
                    enabled=True,
                    configuration={},
                ),
                RestaurantServiceConfiguration(
                    organization_id=org.id,
                    restaurant_id=restaurant.id,
                    service_type=ServiceType.TAKEAWAY.value,
                    enabled=True,
                    configuration={},
                ),
            ]
        )
        await session.flush()

    publication = (
        await session.execute(
            select(RestaurantPublication).where(
                RestaurantPublication.restaurant_id == restaurant.id
            )
        )
    ).scalar_one_or_none()
    if publication is None or publication.published_snapshot is None:
        await RestaurantPublicationService(session).publish(
            organization_id=org.id,
            restaurant_id=restaurant.id,
            actor_user_id=owner.id,
            public_slug=rest_slug,
            change_summary="Initial MVP pilot publication",
        )

    branch = (
        await session.execute(
            select(Branch).where(
                Branch.restaurant_id == restaurant.id, Branch.slug == "main-branch"
            )
        )
    ).scalar_one_or_none()
    if branch is None:
        branch = Branch(
            id=uuid.uuid4(),
            organization_id=org.id,
            restaurant_id=restaurant.id,
            name="Main Branch",
            slug="main-branch",
            status=BranchStatus.ACTIVE,
        )
        session.add(branch)
        await session.flush()

    menu = (
        await session.execute(
            select(Menu).where(Menu.restaurant_id == restaurant.id, Menu.slug == "all-day-menu")
        )
    ).scalar_one_or_none()
    if menu is None:
        menu = Menu(
            id=uuid.uuid4(),
            organization_id=org.id,
            restaurant_id=restaurant.id,
            name="All Day Menu",
            slug="all-day-menu",
            status="ACTIVE",
        )
        session.add(menu)
        await session.flush()

        category = MenuCategory(
            id=uuid.uuid4(),
            organization_id=org.id,
            restaurant_id=restaurant.id,
            menu_id=menu.id,
            name="Signature Mains",
        )
        session.add(category)
        await session.flush()

        pizza = MenuProduct(
            id=uuid.uuid4(),
            organization_id=org.id,
            restaurant_id=restaurant.id,
            category_id=category.id,
            name="Margherita Pizza",
            slug="margherita-pizza",
            short_description="San Marzano tomato, fresh mozzarella, and basil.",
            base_price_minor=34900,
            currency_code="INR",
            status="ACTIVE",
            manual_availability="AVAILABLE",
            dietary_attributes=["VEGETARIAN"],
        )
        tikka = MenuProduct(
            id=uuid.uuid4(),
            organization_id=org.id,
            restaurant_id=restaurant.id,
            category_id=category.id,
            name="Paneer Tikka",
            slug="paneer-tikka",
            short_description="Char-grilled cottage cheese with mint chutney.",
            base_price_minor=29900,
            currency_code="INR",
            status="ACTIVE",
            manual_availability="AVAILABLE",
            dietary_attributes=["VEGETARIAN"],
        )
        session.add_all([pizza, tikka])
        await session.flush()

        snapshot = {
            "id": str(menu.id),
            "name": menu.name,
            "menu_type": "ALL_DAY",
            "categories": [
                {
                    "id": str(category.id),
                    "name": category.name,
                    "products": [
                        {
                            "id": str(pizza.id),
                            "name": pizza.name,
                            "short_description": pizza.short_description,
                            "base_price_minor": pizza.base_price_minor,
                            "currency_code": pizza.currency_code,
                            "available": True,
                            "dietary_tags": ["VEGETARIAN"],
                        },
                        {
                            "id": str(tikka.id),
                            "name": tikka.name,
                            "short_description": tikka.short_description,
                            "base_price_minor": tikka.base_price_minor,
                            "currency_code": tikka.currency_code,
                            "available": True,
                            "dietary_tags": ["VEGETARIAN"],
                        },
                    ],
                }
            ],
        }
        digest = hashlib.sha256(json.dumps(snapshot, sort_keys=True).encode("utf-8")).hexdigest()
        version = MenuVersion(
            organization_id=org.id,
            restaurant_id=restaurant.id,
            menu_id=menu.id,
            version_number=1,
            status="PUBLISHED",
            snapshot_json=snapshot,
            content_hash=digest,
            published_by=owner.id,
            published_at=datetime.now(UTC),
        )
        session.add(version)
        await session.flush()
        menu.published_version_id = version.id
    elif menu.published_version_id is None:
        existing_version = (
            await session.execute(
                select(MenuVersion)
                .where(MenuVersion.menu_id == menu.id)
                .order_by(MenuVersion.version_number.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if existing_version is not None:
            menu.published_version_id = existing_version.id

    qr = (
        await session.execute(select(RestaurantQRCode).where(RestaurantQRCode.code == "pilot-main"))
    ).scalar_one_or_none()
    if qr is None:
        session.add(
            RestaurantQRCode(
                organization_id=org.id,
                restaurant_id=restaurant.id,
                branch_id=branch.id,
                code="pilot-main",
                label="Pilot Bistro Main QR",
                target_type="restaurant",
                target_url="/r/pilot-bistro?branch=main-branch&qr=pilot-main",
                is_active=True,
                created_by=owner.id,
            )
        )

    await session.flush()

    platform_admin = (
        await session.execute(select(User).where(User.normalized_email == admin_email))
    ).scalar_one_or_none()
    if platform_admin is None:
        platform_admin = User(
            id=uuid.uuid4(),
            email=admin_email,
            normalized_email=admin_email,
            display_name="Platform Admin",
            email_verified=True,
            status=UserStatus.ACTIVE,
        )
        session.add(platform_admin)
        await session.flush()
        session.add(
            UserCredential(user_id=platform_admin.id, password_hash=hash_password(admin_password))
        )

    pm = (
        await session.execute(
            select(PlatformMembership).where(PlatformMembership.user_id == platform_admin.id)
        )
    ).scalar_one_or_none()
    if pm is None:
        session.add(
            PlatformMembership(
                user_id=platform_admin.id,
                role=PlatformRole.PLATFORM_ADMIN,
                status=PlatformMembershipStatus.ACTIVE,
            )
        )

    await session.commit()
    return {
        "owner_email": owner.email,
        "platform_admin_email": platform_admin.email,
        "organization_slug": org.slug,
        "restaurant_slug": restaurant.slug,
        "branch_slug": branch.slug,
        "menu_slug": menu.slug,
    }


async def _main() -> None:
    async with AsyncSessionFactory() as session:
        result = await seed_mvp(session)
        print("MVP seed completed:", json.dumps(result))


if __name__ == "__main__":
    asyncio.run(_main())
