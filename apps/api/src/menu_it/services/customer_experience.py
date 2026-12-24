"""Phase 11 Customer Experience & Engagement application services."""

from __future__ import annotations

import hashlib
import uuid
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.database.models.customer_experience import (
    CustomerAddress,
    CustomerConsent,
    CustomerFavorite,
    CustomerProfile,
    LoyaltyAccount,
    LoyaltyProgram,
    LoyaltyTransaction,
    NotificationPreference,
    Promotion,
    PromotionRedemption,
    RatingAggregate,
    Review,
    SupportTicket,
    SupportTicketMessage,
)
from menu_it.database.models.event_outbox import EventOutboxModel
from menu_it.database.models.ordering import Order, OrderItem
from menu_it.database.models.restaurant import Restaurant
from menu_it.database.models.user import User
from menu_it.database.models.user_profile import UserProfile
from menu_it.services.ordering import CartService


class CustomerExperienceError(Exception):
    """Domain error for Phase 11 customer engagement operations."""

    def __init__(self, message: str, *, code: str = "CUSTOMER_ENGAGEMENT_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.code = code


async def _emit_outbox(
    session: AsyncSession,
    *,
    event_type: str,
    organization_id: uuid.UUID | None,
    actor_user_id: uuid.UUID | None,
    payload: dict[str, Any],
) -> None:
    session.add(
        EventOutboxModel(
            event_id=uuid.uuid4(),
            event_type=event_type,
            schema_version=1,
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            correlation_id=str(uuid.uuid4()),
            payload=payload,
            occurred_at=datetime.now(UTC),
        )
    )


class CustomerProfileService:
    """Manages customer dining preferences, addresses, consents, and notification prefs."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_or_create_profile(self, user_id: uuid.UUID) -> dict[str, Any]:
        user = await self.session.get(User, user_id)
        if not user:
            raise CustomerExperienceError("User not found.", code="USER_NOT_FOUND")
        up = (
            await self.session.execute(select(UserProfile).where(UserProfile.user_id == user_id))
        ).scalar_one_or_none()
        cp = (
            await self.session.execute(
                select(CustomerProfile).where(CustomerProfile.user_id == user_id)
            )
        ).scalar_one_or_none()
        if cp is None:
            cp = CustomerProfile(user_id=user_id, last_active_at=datetime.now(UTC))
            self.session.add(cp)
            await self.session.flush()
        return {
            "user_id": user.id,
            "email": user.email,
            "display_name": user.display_name,
            "first_name": up.first_name if up else None,
            "last_name": up.last_name if up else None,
            "phone_number": up.phone_number if up else None,
            "preferred_channel": cp.preferred_channel,
            "dietary_preferences": cp.dietary_preferences,
            "allergens": cp.allergens,
            "default_language": cp.default_language,
            "default_currency": cp.default_currency,
            "birth_month": cp.birth_month,
            "birth_day": cp.birth_day,
        }

    async def update_profile(self, user_id: uuid.UUID, updates: dict[str, Any]) -> dict[str, Any]:
        await self.get_or_create_profile(user_id)
        cp = (
            await self.session.execute(
                select(CustomerProfile).where(CustomerProfile.user_id == user_id)
            )
        ).scalar_one()
        for field in (
            "preferred_channel",
            "dietary_preferences",
            "allergens",
            "default_language",
            "default_currency",
            "birth_month",
            "birth_day",
        ):
            if field in updates and updates[field] is not None:
                setattr(cp, field, updates[field])
        cp.last_active_at = datetime.now(UTC)

        up = (
            await self.session.execute(select(UserProfile).where(UserProfile.user_id == user_id))
        ).scalar_one_or_none()
        if up is None:
            up = UserProfile(user_id=user_id)
            self.session.add(up)
        for field in ("first_name", "last_name", "phone_number"):
            if field in updates and updates[field] is not None:
                setattr(up, field, updates[field])

        await _emit_outbox(
            self.session,
            event_type="customer.profile.updated",
            organization_id=None,
            actor_user_id=user_id,
            payload={"user_id": str(user_id)},
        )
        await self.session.commit()
        return await self.get_or_create_profile(user_id)

    async def list_addresses(self, user_id: uuid.UUID) -> list[CustomerAddress]:
        res = await self.session.execute(
            select(CustomerAddress)
            .where(CustomerAddress.user_id == user_id)
            .order_by(CustomerAddress.is_default.desc(), CustomerAddress.created_at.desc())
        )
        return list(res.scalars().all())

    async def add_address(self, user_id: uuid.UUID, data: dict[str, Any]) -> CustomerAddress:
        if data.get("is_default"):
            existing = await self.list_addresses(user_id)
            for addr in existing:
                addr.is_default = False
        addr = CustomerAddress(user_id=user_id, **data)
        self.session.add(addr)
        await self.session.commit()
        await self.session.refresh(addr)
        return addr

    async def delete_address(self, user_id: uuid.UUID, address_id: uuid.UUID) -> None:
        addr = await self.session.get(CustomerAddress, address_id)
        if not addr or addr.user_id != user_id:
            raise CustomerExperienceError("Address not found.", code="ADDRESS_NOT_FOUND")
        await self.session.delete(addr)
        await self.session.commit()

    async def list_consents(self, user_id: uuid.UUID) -> list[CustomerConsent]:
        res = await self.session.execute(
            select(CustomerConsent).where(CustomerConsent.user_id == user_id)
        )
        return list(res.scalars().all())

    async def upsert_consent(
        self,
        *,
        user_id: uuid.UUID,
        consent_type: str,
        granted: bool,
        organization_id: uuid.UUID | None = None,
        source: str = "WEB",
    ) -> CustomerConsent:
        stmt = select(CustomerConsent).where(
            CustomerConsent.user_id == user_id,
            CustomerConsent.consent_type == consent_type,
        )
        if organization_id is None:
            stmt = stmt.where(CustomerConsent.organization_id.is_(None))
        else:
            stmt = stmt.where(CustomerConsent.organization_id == organization_id)
        existing = (await self.session.execute(stmt)).scalar_one_or_none()
        now = datetime.now(UTC)
        if existing is None:
            existing = CustomerConsent(
                user_id=user_id,
                organization_id=organization_id,
                consent_type=consent_type,
                granted=granted,
                granted_at=now if granted else None,
                revoked_at=None if granted else now,
                source=source,
            )
            self.session.add(existing)
        else:
            existing.granted = granted
            existing.source = source
            if granted:
                existing.granted_at = now
                existing.revoked_at = None
            else:
                existing.revoked_at = now
        await self.session.commit()
        await self.session.refresh(existing)
        return existing

    async def get_or_create_notification_prefs(self, user_id: uuid.UUID) -> NotificationPreference:
        pref = (
            await self.session.execute(
                select(NotificationPreference).where(NotificationPreference.user_id == user_id)
            )
        ).scalar_one_or_none()
        if pref is None:
            pref = NotificationPreference(user_id=user_id)
            self.session.add(pref)
            await self.session.commit()
            await self.session.refresh(pref)
        return pref

    async def update_notification_prefs(
        self, user_id: uuid.UUID, updates: dict[str, Any]
    ) -> NotificationPreference:
        pref = await self.get_or_create_notification_prefs(user_id)
        for field in (
            "order_updates_in_app",
            "order_updates_email",
            "order_updates_push",
            "promotions_email",
            "promotions_push",
            "loyalty_updates_in_app",
            "quiet_hours_start",
            "quiet_hours_end",
        ):
            if field in updates and updates[field] is not None:
                setattr(pref, field, updates[field])
        await self.session.commit()
        await self.session.refresh(pref)
        return pref


class CustomerOrderEngagementService:
    """Customer order history, guest-order claiming, repeat ordering, and favorites."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def list_customer_orders(
        self, user_id: uuid.UUID, restaurant_id: uuid.UUID | None = None
    ) -> list[Order]:
        stmt = select(Order).where(Order.customer_id == user_id)
        if restaurant_id is not None:
            stmt = stmt.where(Order.restaurant_id == restaurant_id)
        stmt = stmt.order_by(Order.submitted_at.desc()).limit(50)
        return list((await self.session.execute(stmt)).scalars().all())

    async def claim_guest_order(self, *, user_id: uuid.UUID, tracking_token: str) -> Order:
        token_hash = hashlib.sha256(tracking_token.strip().encode("utf-8")).hexdigest()
        order = (
            await self.session.execute(
                select(Order).where(
                    (Order.tracking_token_hash == token_hash)
                    | (Order.tracking_token_hash == tracking_token.strip())
                )
            )
        ).scalar_one_or_none()
        if order is None:
            raise CustomerExperienceError(
                "No matching guest order found for tracking token.", code="ORDER_NOT_FOUND"
            )
        if order.customer_id is not None and order.customer_id != user_id:
            raise CustomerExperienceError(
                "Order is already claimed by another account.", code="ORDER_ALREADY_CLAIMED"
            )
        order.customer_id = user_id
        await _emit_outbox(
            self.session,
            event_type="customer.guest_orders.claimed",
            organization_id=order.organization_id,
            actor_user_id=user_id,
            payload={"order_id": str(order.id), "user_id": str(user_id)},
        )
        await self.session.commit()
        await self.session.refresh(order)
        return order

    async def reorder_into_cart(self, *, user_id: uuid.UUID, order_id: uuid.UUID) -> uuid.UUID:
        order = await self.session.get(Order, order_id)
        if not order or order.customer_id != user_id:
            raise CustomerExperienceError("Order not found for customer.", code="ORDER_NOT_FOUND")
        items = list(
            (await self.session.execute(select(OrderItem).where(OrderItem.order_id == order.id)))
            .scalars()
            .all()
        )
        if not items:
            raise CustomerExperienceError("Order has no items to reorder.", code="EMPTY_ORDER")
        cart_svc = CartService(self.session)
        cart, _ = await cart_svc.create_cart(
            branch_id=order.branch_id,
            customer_id=user_id,
        )
        for item in items:
            try:
                await cart_svc.add_item(
                    cart_id=cart.id,
                    product_id=item.source_product_id,
                    quantity=item.quantity,
                    customer_id=user_id,
                    special_instructions=item.notes,
                )
            except Exception:
                continue
        return cart.id

    async def list_favorites(self, user_id: uuid.UUID) -> list[CustomerFavorite]:
        res = await self.session.execute(
            select(CustomerFavorite)
            .where(CustomerFavorite.user_id == user_id)
            .order_by(CustomerFavorite.created_at.desc())
        )
        return list(res.scalars().all())

    async def add_favorite(
        self,
        *,
        user_id: uuid.UUID,
        restaurant_id: uuid.UUID,
        target_type: str,
        target_id: uuid.UUID,
        notes: str | None = None,
    ) -> CustomerFavorite:
        rest = await self.session.get(Restaurant, restaurant_id)
        if not rest:
            raise CustomerExperienceError("Restaurant not found.", code="RESTAURANT_NOT_FOUND")
        existing = (
            await self.session.execute(
                select(CustomerFavorite).where(
                    CustomerFavorite.user_id == user_id,
                    CustomerFavorite.target_type == target_type,
                    CustomerFavorite.target_id == target_id,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            existing.notes = notes
            await self.session.commit()
            await self.session.refresh(existing)
            return existing
        fav = CustomerFavorite(
            user_id=user_id,
            organization_id=rest.organization_id,
            restaurant_id=rest.id,
            target_type=target_type,
            target_id=target_id,
            notes=notes,
        )
        self.session.add(fav)
        await self.session.commit()
        await self.session.refresh(fav)
        return fav

    async def remove_favorite(
        self, *, user_id: uuid.UUID, target_type: str, target_id: uuid.UUID
    ) -> None:
        fav = (
            await self.session.execute(
                select(CustomerFavorite).where(
                    CustomerFavorite.user_id == user_id,
                    CustomerFavorite.target_type == target_type,
                    CustomerFavorite.target_id == target_id,
                )
            )
        ).scalar_one_or_none()
        if not fav:
            raise CustomerExperienceError("Favorite not found.", code="FAVORITE_NOT_FOUND")
        await self.session.delete(fav)
        await self.session.commit()


class ReviewService:
    """Reviews, verified-purchase checks, moderation, and rating aggregates."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def _recompute_aggregate(
        self,
        *,
        organization_id: uuid.UUID,
        restaurant_id: uuid.UUID,
        target_type: str,
        target_id: uuid.UUID,
    ) -> None:
        stmt = select(Review).where(
            Review.restaurant_id == restaurant_id,
            Review.moderation_status == "PUBLISHED",
        )
        if target_type == "PRODUCT":
            stmt = stmt.where(Review.product_id == target_id)
        rows = list((await self.session.execute(stmt)).scalars().all())
        counts = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        for r in rows:
            counts[max(1, min(5, r.rating))] += 1
        total = len(rows)
        avg = (
            (Decimal(sum(r.rating for r in rows)) / Decimal(total)).quantize(Decimal("0.01"))
            if total > 0
            else Decimal("0.00")
        )
        agg = (
            await self.session.execute(
                select(RatingAggregate).where(
                    RatingAggregate.target_type == target_type,
                    RatingAggregate.target_id == target_id,
                )
            )
        ).scalar_one_or_none()
        if agg is None:
            agg = RatingAggregate(
                organization_id=organization_id,
                restaurant_id=restaurant_id,
                target_type=target_type,
                target_id=target_id,
            )
            self.session.add(agg)
        agg.review_count = total
        agg.average_rating = avg
        agg.rating_1_count = counts[1]
        agg.rating_2_count = counts[2]
        agg.rating_3_count = counts[3]
        agg.rating_4_count = counts[4]
        agg.rating_5_count = counts[5]

    async def submit_review(
        self,
        *,
        user_id: uuid.UUID,
        restaurant_id: uuid.UUID,
        rating: int,
        title: str | None = None,
        comment: str | None = None,
        order_id: uuid.UUID | None = None,
        product_id: uuid.UUID | None = None,
    ) -> Review:
        if rating < 1 or rating > 5:
            raise CustomerExperienceError("Rating must be between 1 and 5.", code="INVALID_RATING")
        rest = await self.session.get(Restaurant, restaurant_id)
        if not rest:
            raise CustomerExperienceError("Restaurant not found.", code="RESTAURANT_NOT_FOUND")
        verified = False
        if order_id is not None:
            order = await self.session.get(Order, order_id)
            if (
                order
                and order.customer_id == user_id
                and order.restaurant_id == restaurant_id
                and order.order_status == "COMPLETED"
            ):
                verified = True
        else:
            completed_count = (
                await self.session.execute(
                    select(func.count(Order.id)).where(
                        Order.customer_id == user_id,
                        Order.restaurant_id == restaurant_id,
                        Order.order_status == "COMPLETED",
                    )
                )
            ).scalar_one()
            verified = int(completed_count or 0) > 0

        review = Review(
            organization_id=rest.organization_id,
            restaurant_id=rest.id,
            user_id=user_id,
            order_id=order_id,
            product_id=product_id,
            rating=rating,
            title=title,
            comment=comment,
            is_verified_purchase=verified,
            moderation_status="PUBLISHED",
        )
        self.session.add(review)
        await self.session.flush()
        await self._recompute_aggregate(
            organization_id=rest.organization_id,
            restaurant_id=rest.id,
            target_type="RESTAURANT",
            target_id=rest.id,
        )
        if product_id is not None:
            await self._recompute_aggregate(
                organization_id=rest.organization_id,
                restaurant_id=rest.id,
                target_type="PRODUCT",
                target_id=product_id,
            )
        await _emit_outbox(
            self.session,
            event_type="customer.review.submitted",
            organization_id=rest.organization_id,
            actor_user_id=user_id,
            payload={"review_id": str(review.id), "restaurant_id": str(rest.id), "rating": rating},
        )
        await self.session.commit()
        await self.session.refresh(review)
        return review

    async def moderate_review(
        self,
        *,
        organization_id: uuid.UUID,
        review_id: uuid.UUID,
        moderation_status: str,
        staff_user_id: uuid.UUID,
    ) -> Review:
        review = await self.session.get(Review, review_id)
        if not review or review.organization_id != organization_id:
            raise CustomerExperienceError("Review not found.", code="REVIEW_NOT_FOUND")
        if moderation_status not in {"PENDING", "PUBLISHED", "HIDDEN", "FLAGGED"}:
            raise CustomerExperienceError("Invalid moderation status.", code="INVALID_STATUS")
        review.moderation_status = moderation_status
        await self._recompute_aggregate(
            organization_id=review.organization_id,
            restaurant_id=review.restaurant_id,
            target_type="RESTAURANT",
            target_id=review.restaurant_id,
        )
        if review.product_id is not None:
            await self._recompute_aggregate(
                organization_id=review.organization_id,
                restaurant_id=review.restaurant_id,
                target_type="PRODUCT",
                target_id=review.product_id,
            )
        await _emit_outbox(
            self.session,
            event_type="customer.review.moderated",
            organization_id=organization_id,
            actor_user_id=staff_user_id,
            payload={"review_id": str(review.id), "status": moderation_status},
        )
        await self.session.commit()
        await self.session.refresh(review)
        return review

    async def reply_to_review(
        self,
        *,
        organization_id: uuid.UUID,
        review_id: uuid.UUID,
        reply: str,
        staff_user_id: uuid.UUID,
    ) -> Review:
        review = await self.session.get(Review, review_id)
        if not review or review.organization_id != organization_id:
            raise CustomerExperienceError("Review not found.", code="REVIEW_NOT_FOUND")
        review.staff_reply = reply
        review.staff_replied_by = staff_user_id
        review.staff_replied_at = datetime.now(UTC)
        await self.session.commit()
        await self.session.refresh(review)
        return review


class LoyaltyService:
    """Loyalty program config, balances, and append-only point ledger."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_or_create_program(
        self, *, organization_id: uuid.UUID, restaurant_id: uuid.UUID
    ) -> LoyaltyProgram:
        rest = (
            await self.session.execute(
                select(Restaurant.id).where(
                    Restaurant.id == restaurant_id,
                    Restaurant.organization_id == organization_id,
                )
            )
        ).scalar_one_or_none()
        if rest is None:
            raise CustomerExperienceError(
                "Restaurant not found in this organization.", code="RESTAURANT_NOT_FOUND"
            )
        prog = (
            await self.session.execute(
                select(LoyaltyProgram).where(
                    LoyaltyProgram.organization_id == organization_id,
                    LoyaltyProgram.restaurant_id == restaurant_id,
                )
            )
        ).scalar_one_or_none()
        if prog is None:
            prog = LoyaltyProgram(
                organization_id=organization_id,
                restaurant_id=restaurant_id,
                tiers_config=[
                    {"name": "BRONZE", "min_lifetime_points": 0},
                    {"name": "SILVER", "min_lifetime_points": 500},
                    {"name": "GOLD", "min_lifetime_points": 2000},
                ],
            )
            self.session.add(prog)
            await self.session.commit()
            await self.session.refresh(prog)
        return prog

    async def update_program(
        self,
        *,
        organization_id: uuid.UUID,
        restaurant_id: uuid.UUID,
        updates: dict[str, Any],
    ) -> LoyaltyProgram:
        prog = await self.get_or_create_program(
            organization_id=organization_id, restaurant_id=restaurant_id
        )
        for field in (
            "name",
            "is_active",
            "points_per_currency_unit",
            "currency_unit_minor",
            "redemption_value_minor_per_point",
            "min_redeem_points",
            "expiry_days",
            "tiers_config",
        ):
            if field in updates and updates[field] is not None:
                setattr(prog, field, updates[field])
        await self.session.commit()
        await self.session.refresh(prog)
        return prog

    def _resolve_tier(self, lifetime: int, tiers_config: list[dict[str, Any]]) -> str:
        tier = "BRONZE"
        best = -1
        for entry in tiers_config or []:
            threshold = int(entry.get("min_lifetime_points", 0))
            if lifetime >= threshold and threshold >= best:
                best = threshold
                tier = str(entry.get("name", tier))
        return tier

    async def record_points(
        self,
        *,
        organization_id: uuid.UUID,
        restaurant_id: uuid.UUID,
        user_id: uuid.UUID,
        transaction_type: str,
        points_delta: int,
        description: str,
        order_id: uuid.UUID | None = None,
        idempotency_key: str | None = None,
    ) -> LoyaltyTransaction:
        if idempotency_key:
            existing = (
                await self.session.execute(
                    select(LoyaltyTransaction).where(
                        LoyaltyTransaction.organization_id == organization_id,
                        LoyaltyTransaction.idempotency_key == idempotency_key,
                    )
                )
            ).scalar_one_or_none()
            if existing is not None:
                return existing

        prog = await self.get_or_create_program(
            organization_id=organization_id, restaurant_id=restaurant_id
        )
        acct = (
            await self.session.execute(
                select(LoyaltyAccount).where(
                    LoyaltyAccount.program_id == prog.id, LoyaltyAccount.user_id == user_id
                )
            )
        ).scalar_one_or_none()
        if acct is None:
            acct = LoyaltyAccount(
                program_id=prog.id,
                organization_id=organization_id,
                restaurant_id=restaurant_id,
                user_id=user_id,
            )
            self.session.add(acct)
            await self.session.flush()

        new_balance = acct.points_balance + points_delta
        if new_balance < 0:
            raise CustomerExperienceError(
                "Insufficient loyalty points balance.", code="INSUFFICIENT_POINTS"
            )
        acct.points_balance = new_balance
        if points_delta > 0 and transaction_type in {"EARN", "ADJUST"}:
            acct.lifetime_points_earned += points_delta
        acct.tier_name = self._resolve_tier(acct.lifetime_points_earned, prog.tiers_config)

        expires_at = (
            datetime.now(UTC) + timedelta(days=prog.expiry_days)
            if prog.expiry_days and points_delta > 0
            else None
        )
        tx = LoyaltyTransaction(
            account_id=acct.id,
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            user_id=user_id,
            transaction_type=transaction_type,
            points_delta=points_delta,
            balance_after=new_balance,
            order_id=order_id,
            description=description,
            idempotency_key=idempotency_key,
            expires_at=expires_at,
        )
        self.session.add(tx)
        await _emit_outbox(
            self.session,
            event_type=(
                "customer.loyalty.points_earned"
                if points_delta >= 0
                else "customer.loyalty.points_redeemed"
            ),
            organization_id=organization_id,
            actor_user_id=user_id,
            payload={
                "restaurant_id": str(restaurant_id),
                "user_id": str(user_id),
                "points_delta": points_delta,
                "balance_after": new_balance,
            },
        )
        await self.session.commit()
        await self.session.refresh(tx)
        return tx


class PromotionService:
    """Coupon and promotional campaign validation & redemption."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_promotion(
        self, *, organization_id: uuid.UUID, restaurant_id: uuid.UUID, data: dict[str, Any]
    ) -> Promotion:
        rest = (
            await self.session.execute(
                select(Restaurant.id).where(
                    Restaurant.id == restaurant_id,
                    Restaurant.organization_id == organization_id,
                )
            )
        ).scalar_one_or_none()
        if rest is None:
            raise CustomerExperienceError(
                "Restaurant not found in this organization.", code="RESTAURANT_NOT_FOUND"
            )
        code = str(data["code"]).strip().upper()
        existing = (
            await self.session.execute(
                select(Promotion).where(
                    Promotion.organization_id == organization_id,
                    Promotion.restaurant_id == restaurant_id,
                    Promotion.code == code,
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            raise CustomerExperienceError("Promo code already exists.", code="DUPLICATE_PROMO_CODE")
        promo = Promotion(
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            code=code,
            title=data["title"],
            description=data.get("description"),
            discount_type=data["discount_type"],
            discount_value=int(data["discount_value"]),
            max_discount_minor=data.get("max_discount_minor"),
            min_order_minor=int(data.get("min_order_minor", 0)),
            applicable_channels=data.get("applicable_channels") or [],
            max_total_uses=data.get("max_total_uses"),
            max_uses_per_customer=int(data.get("max_uses_per_customer", 1)),
            starts_at=data.get("starts_at"),
            ends_at=data.get("ends_at"),
            is_active=bool(data.get("is_active", True)),
        )
        self.session.add(promo)
        await self.session.commit()
        await self.session.refresh(promo)
        return promo

    async def validate_promotion(
        self,
        *,
        restaurant_id: uuid.UUID,
        code: str,
        order_subtotal_minor: int,
        order_channel: str,
        user_id: uuid.UUID | None = None,
        for_update: bool = False,
    ) -> dict[str, Any]:
        normalized = code.strip().upper()
        stmt = select(Promotion).where(
            Promotion.restaurant_id == restaurant_id, Promotion.code == normalized
        )
        if for_update:
            stmt = stmt.with_for_update()
        promo = (await self.session.execute(stmt)).scalar_one_or_none()
        if not promo or not promo.is_active:
            raise CustomerExperienceError(
                "Promotion code is invalid or inactive.", code="INVALID_PROMO"
            )
        now = datetime.now(UTC)
        if promo.starts_at and promo.starts_at.replace(tzinfo=UTC) > now:
            raise CustomerExperienceError(
                "Promotion has not started yet.", code="PROMO_NOT_STARTED"
            )
        if promo.ends_at and promo.ends_at.replace(tzinfo=UTC) < now:
            raise CustomerExperienceError("Promotion has expired.", code="PROMO_EXPIRED")
        if order_subtotal_minor < promo.min_order_minor:
            raise CustomerExperienceError(
                "Order subtotal does not meet promotion minimum.", code="PROMO_MIN_ORDER"
            )
        if promo.applicable_channels and order_channel not in promo.applicable_channels:
            raise CustomerExperienceError(
                "Promotion is not valid for this order channel.", code="PROMO_CHANNEL"
            )
        if promo.max_total_uses is not None and promo.current_uses >= promo.max_total_uses:
            raise CustomerExperienceError(
                "Promotion usage limit has been reached.", code="PROMO_LIMIT_REACHED"
            )
        if user_id is not None:
            user_uses = (
                await self.session.execute(
                    select(func.count(PromotionRedemption.id)).where(
                        PromotionRedemption.promotion_id == promo.id,
                        PromotionRedemption.user_id == user_id,
                        PromotionRedemption.status == "REDEEMED",
                    )
                )
            ).scalar_one()
            if int(user_uses or 0) >= promo.max_uses_per_customer:
                raise CustomerExperienceError(
                    "Customer promotion usage limit reached.", code="PROMO_CUSTOMER_LIMIT"
                )

        if promo.discount_type == "PERCENTAGE":
            discount = (order_subtotal_minor * promo.discount_value) // 10_000
            if promo.max_discount_minor is not None:
                discount = min(discount, promo.max_discount_minor)
        elif promo.discount_type == "FIXED_MINOR":
            discount = min(order_subtotal_minor, promo.discount_value)
        else:
            discount = 0

        return {
            "promotion_id": promo.id,
            "code": promo.code,
            "title": promo.title,
            "discount_type": promo.discount_type,
            "discount_minor": max(0, int(discount)),
        }


class SupportService:
    """Customer support tickets and threaded conversation."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def create_ticket(
        self,
        *,
        user_id: uuid.UUID,
        restaurant_id: uuid.UUID,
        subject: str,
        body: str,
        category: str = "GENERAL",
        priority: str = "NORMAL",
        order_id: uuid.UUID | None = None,
    ) -> SupportTicket:
        rest = await self.session.get(Restaurant, restaurant_id)
        if not rest:
            raise CustomerExperienceError("Restaurant not found.", code="RESTAURANT_NOT_FOUND")
        ticket_num = f"SUP-{uuid.uuid4().hex[:8].upper()}"
        ticket = SupportTicket(
            organization_id=rest.organization_id,
            restaurant_id=rest.id,
            user_id=user_id,
            order_id=order_id,
            ticket_number=ticket_num,
            category=category,
            priority=priority,
            status="OPEN",
            subject=subject,
        )
        self.session.add(ticket)
        await self.session.flush()
        self.session.add(
            SupportTicketMessage(
                ticket_id=ticket.id,
                sender_user_id=user_id,
                sender_role="CUSTOMER",
                body=body,
                is_internal_note=False,
            )
        )
        await _emit_outbox(
            self.session,
            event_type="customer.support_ticket.created",
            organization_id=rest.organization_id,
            actor_user_id=user_id,
            payload={"ticket_id": str(ticket.id), "ticket_number": ticket_num},
        )
        await self.session.commit()
        await self.session.refresh(ticket)
        return ticket

    async def add_message(
        self,
        *,
        ticket_id: uuid.UUID,
        sender_user_id: uuid.UUID,
        sender_role: str,
        body: str,
        is_internal_note: bool = False,
    ) -> SupportTicketMessage:
        ticket = await self.session.get(SupportTicket, ticket_id)
        if not ticket:
            raise CustomerExperienceError("Support ticket not found.", code="TICKET_NOT_FOUND")
        msg = SupportTicketMessage(
            ticket_id=ticket.id,
            sender_user_id=sender_user_id,
            sender_role=sender_role,
            body=body,
            is_internal_note=is_internal_note,
        )
        self.session.add(msg)
        await self.session.commit()
        await self.session.refresh(msg)
        return msg

    async def update_ticket_status(
        self,
        *,
        organization_id: uuid.UUID,
        ticket_id: uuid.UUID,
        status: str,
        priority: str | None = None,
        assigned_staff_user_id: uuid.UUID | None = None,
        actor_user_id: uuid.UUID,
    ) -> SupportTicket:
        ticket = await self.session.get(SupportTicket, ticket_id)
        if not ticket or ticket.organization_id != organization_id:
            raise CustomerExperienceError("Support ticket not found.", code="TICKET_NOT_FOUND")
        ticket.status = status
        if priority is not None:
            ticket.priority = priority
        if assigned_staff_user_id is not None:
            ticket.assigned_staff_user_id = assigned_staff_user_id
        if status in {"RESOLVED", "CLOSED"} and ticket.resolved_at is None:
            ticket.resolved_at = datetime.now(UTC)
        await _emit_outbox(
            self.session,
            event_type="customer.support_ticket.updated",
            organization_id=organization_id,
            actor_user_id=actor_user_id,
            payload={"ticket_id": str(ticket.id), "status": status},
        )
        await self.session.commit()
        await self.session.refresh(ticket)
        return ticket
