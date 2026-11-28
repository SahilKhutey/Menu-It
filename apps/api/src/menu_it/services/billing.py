"""P09-11 Menu-It SaaS Subscription Billing & Entitlements integration service."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.payments import (
    Subscription,
    SubscriptionInvoice,
    SubscriptionPlan,
)
from menu_it.database.models.settings import OrganizationSettings
from menu_it.domain.base.errors import BusinessRuleViolationError, EntityNotFoundError
from menu_it.domain.payments.rules import SubscriptionStatus, generate_financial_ref

_DEFAULT_PLANS = (
    {
        "plan_code": "FREE",
        "name": "Free",
        "description": "Single restaurant starter tier",
        "billing_interval": "MONTHLY",
        "price_minor": 0,
        "trial_days": 0,
        "entitlements_json": {
            "max_restaurants": 1,
            "max_branches_per_restaurant": 1,
            "max_active_staff": 5,
        },
    },
    {
        "plan_code": "STARTER",
        "name": "Starter",
        "description": "Single-branch restaurants with full digital ordering",
        "billing_interval": "MONTHLY",
        "price_minor": 149900,
        "trial_days": 14,
        "entitlements_json": {
            "max_restaurants": 2,
            "max_branches_per_restaurant": 3,
            "max_active_staff": 25,
        },
    },
    {
        "plan_code": "GROWTH",
        "name": "Growth",
        "description": "Multi-branch hospitality groups",
        "billing_interval": "MONTHLY",
        "price_minor": 499900,
        "trial_days": 14,
        "entitlements_json": {
            "max_restaurants": 10,
            "max_branches_per_restaurant": 25,
            "max_active_staff": 150,
        },
    },
)


class SubscriptionBillingService:
    """Manages Menu-It SaaS plans, subscriptions, invoices & EntitlementService sync."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_plans(self) -> list[SubscriptionPlan]:
        res = await self.session.execute(
            select(SubscriptionPlan)
            .where(SubscriptionPlan.is_active.is_(True))
            .order_by(SubscriptionPlan.price_minor.asc())
        )
        plans = list(res.scalars().all())
        if not plans:
            for item in _DEFAULT_PLANS:
                self.session.add(SubscriptionPlan(**item))
            await self.session.flush()
            res = await self.session.execute(
                select(SubscriptionPlan)
                .where(SubscriptionPlan.is_active.is_(True))
                .order_by(SubscriptionPlan.price_minor.asc())
            )
            plans = list(res.scalars().all())
        return plans

    async def get_organization_subscription(self, organization_id: UUID) -> Subscription | None:
        res = await self.session.execute(
            select(Subscription)
            .where(Subscription.organization_id == organization_id)
            .order_by(Subscription.created_at.desc())
        )
        return res.scalars().first()

    async def subscribe(
        self,
        *,
        organization_id: UUID,
        plan_code: str,
    ) -> Subscription:
        await self.list_plans()
        plan_res = await self.session.execute(
            select(SubscriptionPlan).where(
                SubscriptionPlan.plan_code == plan_code.strip().upper(),
                SubscriptionPlan.is_active.is_(True),
            )
        )
        plan = plan_res.scalar_one_or_none()
        if plan is None:
            raise EntityNotFoundError(f"Subscription plan '{plan_code}' not found.")

        now = datetime.now(UTC)
        period_end = now + timedelta(days=30 if plan.billing_interval == "MONTHLY" else 365)
        sub = Subscription(
            organization_id=organization_id,
            plan_id=plan.id,
            status=SubscriptionStatus.ACTIVE.value,
            current_period_start=now,
            current_period_end=period_end,
        )
        self.session.add(sub)
        await self.session.flush()

        # Sync entitlements with Phase 03 OrganizationSettings
        os_res = await self.session.execute(
            select(OrganizationSettings).where(
                OrganizationSettings.organization_id == organization_id
            )
        )
        org_settings = os_res.scalar_one_or_none()
        if org_settings is None:
            org_settings = OrganizationSettings(
                organization_id=organization_id,
                settings_payload={"entitlements": dict(plan.entitlements_json)},
            )
            self.session.add(org_settings)
        else:
            payload = dict(org_settings.settings_payload or {})
            payload["entitlements"] = dict(plan.entitlements_json)
            org_settings.settings_payload = payload

        self.session.add(
            SubscriptionInvoice(
                organization_id=organization_id,
                subscription_id=sub.id,
                invoice_number=generate_financial_ref("SAAS-INV"),
                amount_minor=plan.price_minor,
                currency_code=plan.currency_code,
                status="PAID" if plan.price_minor == 0 else "ISSUED",
            )
        )
        self.session.add(
            EventOutboxModel(
                event_type="subscription.activated",
                aggregate_type="subscription",
                aggregate_id=str(sub.id),
                organization_id=organization_id,
                payload={"plan_code": plan.plan_code, "subscription_id": str(sub.id)},
            )
        )
        await self.session.flush()
        return sub

    async def cancel_subscription(self, organization_id: UUID) -> Subscription:
        sub = await self.get_organization_subscription(organization_id)
        if sub is None:
            raise EntityNotFoundError("No active subscription found.")
        if sub.status == SubscriptionStatus.CANCELLED.value:
            raise BusinessRuleViolationError("Subscription is already cancelled.")
        sub.cancel_at_period_end = True
        sub.status = SubscriptionStatus.CANCELLED.value
        sub.cancelled_at = datetime.now(UTC)
        await self.session.flush()
        return sub

    async def list_invoices(self, organization_id: UUID) -> list[SubscriptionInvoice]:
        res = await self.session.execute(
            select(SubscriptionInvoice)
            .where(SubscriptionInvoice.organization_id == organization_id)
            .order_by(SubscriptionInvoice.issued_at.desc())
        )
        return list(res.scalars().all())
