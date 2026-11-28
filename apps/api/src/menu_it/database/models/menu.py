"""Phase 05 Menu Management ORM models (P05-01 through P05-14)."""

import uuid
from datetime import date, datetime, time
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
    SmallInteger,
    String,
    Text,
    Time,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from menu_it.database.base import Base
from menu_it.database.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class Menu(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menus"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "slug", name="uq_menus_restaurant_slug"),
        UniqueConstraint("organization_id", "restaurant_id", "id", name="uq_menus_org_rest_id"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_menus_restaurant_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_menus_restaurant_status", "restaurant_id", "status"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    slug: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    menu_type: Mapped[str] = mapped_column(String(40), nullable=False, default="GENERAL")
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="DRAFT")
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, default="UTC")
    published_version_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    categories: Mapped[list["MenuCategory"]] = relationship(
        "MenuCategory", back_populates="menu", cascade="all, delete-orphan"
    )


class MenuCategory(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_categories"
    __table_args__ = (
        UniqueConstraint("restaurant_id", "id", name="uq_menu_categories_rest_id"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "menu_id"],
            ["menus.organization_id", "menus.restaurant_id", "menus.id"],
            name="fk_menu_categories_menu_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_menu_categories_menu_order", "menu_id", "display_order"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    menu_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    parent_category_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("menu_categories.id", ondelete="SET NULL"), nullable=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    image_asset_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_visible: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="ACTIVE")

    menu: Mapped["Menu"] = relationship("Menu", back_populates="categories")
    products: Mapped[list["MenuProduct"]] = relationship(
        "MenuProduct", back_populates="category", cascade="all, delete-orphan"
    )


class MenuProduct(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_products"
    __table_args__ = (
        ForeignKeyConstraint(
            ["restaurant_id", "category_id"],
            ["menu_categories.restaurant_id", "menu_categories.id"],
            name="fk_menu_products_category_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_menu_products_category_order", "category_id", "display_order"),
        Index("ix_menu_products_restaurant_status", "restaurant_id", "status"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    category_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    slug: Mapped[str] = mapped_column(String(200), nullable=False)
    short_description: Mapped[str | None] = mapped_column(String(300), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    sku: Mapped[str | None] = mapped_column(String(100), nullable=True)
    base_price_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    currency_code: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    price_display_mode: Mapped[str] = mapped_column(
        String(20), nullable=False, default="tax_exclusive"
    )
    tax_rate_bps: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="ACTIVE")
    manual_availability: Mapped[str] = mapped_column(
        String(30), nullable=False, default="AVAILABLE"
    )
    stock_mode: Mapped[str] = mapped_column(String(30), nullable=False, default="UNTRACKED")
    stock_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    dietary_attributes: Mapped[list[str]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    allergens: Mapped[list[dict[str, str]]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    ingredient_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)

    category: Mapped["MenuCategory"] = relationship("MenuCategory", back_populates="products")


class MenuProductMedia(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_product_media"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    product_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menu_products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    media_asset_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    media_role: Mapped[str] = mapped_column(String(30), nullable=False, default="gallery")
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    alt_text: Mapped[str | None] = mapped_column(String(250), nullable=True)


class ProductVariantGroup(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "product_variant_groups"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    product_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menu_products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    selection_type: Mapped[str] = mapped_column(String(20), nullable=False, default="single")
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    min_selections: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    max_selections: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class ProductVariantOption(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "product_variant_options"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    variant_group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("product_variant_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    sku: Mapped[str | None] = mapped_column(String(100), nullable=True)
    price_adjustment_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    explicit_price_minor: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class ProductAddonGroup(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "product_addon_groups"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    product_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menu_products.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    selection_type: Mapped[str] = mapped_column(String(20), nullable=False, default="multiple")
    is_required: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    min_selections: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    max_selections: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class ProductAddonOption(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "product_addon_options"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    addon_group_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("product_addon_groups.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    price_adjustment_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


class MenuSchedulePeriod(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_schedule_periods"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    menu_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menus.id", ondelete="CASCADE"), nullable=False, index=True
    )
    day_of_week: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class MenuScheduleException(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_schedule_exceptions"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    menu_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menus.id", ondelete="CASCADE"), nullable=False, index=True
    )
    exception_date: Mapped[date] = mapped_column(Date, nullable=False)
    is_closed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    start_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    end_time: Mapped[time | None] = mapped_column(Time, nullable=True)
    reason: Mapped[str | None] = mapped_column(String(250), nullable=True)


class MenuVersion(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_versions"
    __table_args__ = (
        UniqueConstraint("menu_id", "version_number", name="uq_menu_versions_menu_number"),
        Index("ix_menu_versions_menu_number", "menu_id", "version_number"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    menu_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menus.id", ondelete="CASCADE"), nullable=False
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="PUBLISHED")
    snapshot_json: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict
    )
    content_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    published_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MenuImportJob(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "menu_import_jobs"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    menu_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("menus.id", ondelete="CASCADE"), nullable=False, index=True
    )
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="VALIDATION_COMPLETED")
    total_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    valid_rows_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    invalid_rows_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    parsed_payload: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=dict
    )
