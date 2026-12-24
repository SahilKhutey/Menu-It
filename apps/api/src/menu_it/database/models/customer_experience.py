"""Phase 11 Customer Experience & Engagement ORM models."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from menu_it.database.base import Base
from menu_it.database.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class CustomerProfile(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Customer dining preferences extending Phase 02 User/UserProfile."""

    __tablename__ = "customer_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    preferred_channel: Mapped[str] = mapped_column(String(20), nullable=False, default="DINE_IN")
    dietary_preferences: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    allergens: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    default_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en-US")
    default_currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    birth_month: Mapped[int | None] = mapped_column(Integer, nullable=True)
    birth_day: Mapped[int | None] = mapped_column(Integer, nullable=True)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CustomerAddress(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Saved delivery addresses for a customer."""

    __tablename__ = "customer_addresses"
    __table_args__ = (Index("ix_customer_addresses_user", "user_id", "is_default"),)

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    label: Mapped[str] = mapped_column(String(60), nullable=False, default="Home")
    recipient_name: Mapped[str] = mapped_column(String(150), nullable=False)
    phone_number: Mapped[str] = mapped_column(String(32), nullable=False)
    line1: Mapped[str] = mapped_column(String(255), nullable=False)
    line2: Mapped[str | None] = mapped_column(String(255), nullable=True)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    state: Mapped[str | None] = mapped_column(String(100), nullable=True)
    postal_code: Mapped[str] = mapped_column(String(30), nullable=False)
    country_code: Mapped[str] = mapped_column(String(2), nullable=False, default="IN")
    delivery_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class CustomerConsent(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Explicit privacy and marketing consent records."""

    __tablename__ = "customer_consents"
    __table_args__ = (
        UniqueConstraint("user_id", "organization_id", "consent_type", name="uq_customer_consent"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), nullable=True
    )
    consent_type: Mapped[str] = mapped_column(String(40), nullable=False)
    granted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    granted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    source: Mapped[str] = mapped_column(String(40), nullable=False, default="WEB")


class CustomerFavorite(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Saved favorite restaurants or menu products."""

    __tablename__ = "customer_favorites"
    __table_args__ = (
        UniqueConstraint("user_id", "target_type", "target_id", name="uq_customer_favorite"),
        Index("ix_customer_favorites_user_rest", "user_id", "restaurant_id"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    target_type: Mapped[str] = mapped_column(String(20), nullable=False)
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(255), nullable=True)


class Review(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Customer ratings and reviews with verified-purchase and moderation states."""

    __tablename__ = "reviews"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_reviews_restaurant_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_reviews_restaurant_status", "restaurant_id", "moderation_status", "created_at"),
        Index("ix_reviews_user", "user_id", "created_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    order_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("orders.id", ondelete="SET NULL"), nullable=True
    )
    product_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str | None] = mapped_column(String(160), nullable=True)
    comment: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_verified_purchase: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    moderation_status: Mapped[str] = mapped_column(String(20), nullable=False, default="PUBLISHED")
    staff_reply: Mapped[str | None] = mapped_column(Text, nullable=True)
    staff_replied_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    staff_replied_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    helpful_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class RatingAggregate(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Materialized rating summary per restaurant or product."""

    __tablename__ = "rating_aggregates"
    __table_args__ = (
        UniqueConstraint("target_type", "target_id", name="uq_rating_aggregates_target"),
        Index("ix_rating_aggregates_rest", "restaurant_id"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    target_type: Mapped[str] = mapped_column(String(20), nullable=False)
    target_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    review_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    average_rating: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, default=Decimal("0.00")
    )
    rating_1_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rating_2_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rating_3_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rating_4_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    rating_5_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class LoyaltyProgram(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Per-restaurant loyalty rules and tier configuration."""

    __tablename__ = "loyalty_programs"
    __table_args__ = (
        UniqueConstraint("restaurant_id", name="uq_loyalty_programs_restaurant"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_loyalty_programs_restaurant_tenant",
            ondelete="CASCADE",
        ),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False, default="Rewards Club")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    points_per_currency_unit: Mapped[Decimal] = mapped_column(
        Numeric(10, 2), nullable=False, default=Decimal("1.00")
    )
    currency_unit_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=100)
    redemption_value_minor_per_point: Mapped[int] = mapped_column(
        BigInteger, nullable=False, default=100
    )
    min_redeem_points: Mapped[int] = mapped_column(Integer, nullable=False, default=50)
    expiry_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    tiers_config: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )


class LoyaltyAccount(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Customer loyalty balance and tier for a specific restaurant program."""

    __tablename__ = "loyalty_accounts"
    __table_args__ = (
        UniqueConstraint("program_id", "user_id", name="uq_loyalty_accounts_program_user"),
        Index("ix_loyalty_accounts_user", "user_id"),
    )

    program_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("loyalty_programs.id", ondelete="CASCADE"), nullable=False
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    points_balance: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    lifetime_points_earned: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    tier_name: Mapped[str] = mapped_column(String(40), nullable=False, default="BRONZE")


class LoyaltyTransaction(UUIDPrimaryKeyMixin, Base):
    """Append-only loyalty points ledger."""

    __tablename__ = "loyalty_transactions"
    __table_args__ = (
        UniqueConstraint("organization_id", "idempotency_key", name="uq_loyalty_tx_idempotency"),
        Index("ix_loyalty_tx_account_time", "account_id", "created_at"),
    )

    account_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("loyalty_accounts.id", ondelete="CASCADE"), nullable=False
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(20), nullable=False)
    points_delta: Mapped[int] = mapped_column(BigInteger, nullable=False)
    balance_after: Mapped[int] = mapped_column(BigInteger, nullable=False)
    order_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(String(128), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class Promotion(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Restaurant coupon and promotional offer definition."""

    __tablename__ = "promotions"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "code", name="uq_promotions_restaurant_code"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_promotions_restaurant_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_promotions_rest_active", "restaurant_id", "is_active"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    discount_type: Mapped[str] = mapped_column(String(30), nullable=False)
    discount_value: Mapped[int] = mapped_column(BigInteger, nullable=False)
    max_discount_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    min_order_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    applicable_channels: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    max_total_uses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    max_uses_per_customer: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    current_uses: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class PromotionRedemption(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Tracks coupon redemptions per customer and order."""

    __tablename__ = "promotion_redemptions"
    __table_args__ = (Index("ix_promo_redemptions_promo_user", "promotion_id", "user_id"),)

    promotion_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("promotions.id", ondelete="CASCADE"), nullable=False
    )
    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    order_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    discount_applied_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="REDEEMED")
    redeemed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class NotificationPreference(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Customer communication channel preferences layered over FCD-09."""

    __tablename__ = "notification_preferences"

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True, index=True
    )
    order_updates_in_app: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    order_updates_email: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    order_updates_push: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    promotions_email: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    promotions_push: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    loyalty_updates_in_app: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    quiet_hours_start: Mapped[str | None] = mapped_column(String(5), nullable=True)
    quiet_hours_end: Mapped[str | None] = mapped_column(String(5), nullable=True)


class SupportTicket(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Customer support case scoped to a restaurant/order."""

    __tablename__ = "support_tickets"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "ticket_number", name="uq_support_tickets_number"),
        Index("ix_support_tickets_rest_status", "restaurant_id", "status", "created_at"),
        Index("ix_support_tickets_user", "user_id", "created_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    order_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    ticket_number: Mapped[str] = mapped_column(String(40), nullable=False)
    category: Mapped[str] = mapped_column(String(40), nullable=False, default="GENERAL")
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="NORMAL")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="OPEN")
    subject: Mapped[str] = mapped_column(String(200), nullable=False)
    assigned_staff_user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class SupportTicketMessage(UUIDPrimaryKeyMixin, Base):
    """Threaded message or internal note on a support ticket."""

    __tablename__ = "support_ticket_messages"
    __table_args__ = (Index("ix_support_messages_ticket", "ticket_id", "created_at"),)

    ticket_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("support_tickets.id", ondelete="CASCADE"), nullable=False
    )
    sender_user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    sender_role: Mapped[str] = mapped_column(String(20), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_internal_note: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class CustomerEngagementDaily(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Daily customer engagement rollups per restaurant."""

    __tablename__ = "customer_engagement_daily"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "metric_date", name="uq_engagement_daily_rest_date"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    metric_date: Mapped[date] = mapped_column(Date, nullable=False)
    active_customers: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    new_customers: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    returning_customers: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    repeat_orders: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reviews_submitted: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    avg_rating: Mapped[Decimal] = mapped_column(
        Numeric(3, 2), nullable=False, default=Decimal("0.00")
    )
    points_earned: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    points_redeemed: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    promotions_redeemed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tickets_opened: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    tickets_resolved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
