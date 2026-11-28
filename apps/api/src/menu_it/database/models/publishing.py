"""Phase 06 Digital Menu & Publishing Engine ORM models (QR codes, custom domains, analytics)."""

import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from menu_it.database.base import Base
from menu_it.database.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class RestaurantQRCode(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Managed QR code targeting a restaurant, branch, or specific table."""

    __tablename__ = "restaurant_qr_codes"
    __table_args__ = (
        UniqueConstraint("code", name="uq_restaurant_qr_codes_code"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_qr_codes_restaurant_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_qr_codes_org_restaurant", "organization_id", "restaurant_id"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    code: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    target_type: Mapped[str] = mapped_column(String(30), nullable=False, default="restaurant")
    table_number: Mapped[str | None] = mapped_column(String(40), nullable=True)
    target_url: Mapped[str] = mapped_column(String(500), nullable=False)
    scan_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)


class RestaurantCustomDomain(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Custom domain mapping and DNS TXT verification state for a restaurant."""

    __tablename__ = "restaurant_custom_domains"
    __table_args__ = (
        UniqueConstraint("domain", name="uq_restaurant_custom_domains_domain"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_custom_domains_restaurant_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_custom_domains_org_restaurant", "organization_id", "restaurant_id"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    domain: Mapped[str] = mapped_column(String(253), nullable=False, index=True)
    verification_token: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending_verification"
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    last_checked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    failure_reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class MenuAnalyticsDaily(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Privacy-safe daily aggregated public menu engagement counters (no PII)."""

    __tablename__ = "menu_analytics_daily"
    __table_args__ = (
        UniqueConstraint(
            "restaurant_id",
            "metric_date",
            "event_type",
            "scope_key",
            name="uq_menu_analytics_daily_bucket",
        ),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_analytics_restaurant_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_menu_analytics_restaurant_date", "restaurant_id", "metric_date"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    menu_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    metric_date: Mapped[date] = mapped_column(Date, nullable=False)
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    scope_key: Mapped[str] = mapped_column(String(120), nullable=False, default="default")
    count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    metadata_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=dict,
    )
