"""Phase 07 Table & Dining Operations ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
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


class RestaurantFloor(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "restaurant_floors"
    __table_args__ = (
        UniqueConstraint("branch_id", "floor_number", name="uq_restaurant_floors_branch_num"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_floors_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_restaurant_floors_branch", "branch_id", "is_active"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    floor_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    layout_width: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=1000)
    layout_height: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=700)
    background_image_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class RestaurantSection(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "restaurant_sections"
    __table_args__ = (
        UniqueConstraint("floor_id", "name", name="uq_restaurant_sections_floor_name"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_sections_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_restaurant_sections_floor", "floor_id", "sort_order"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    floor_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("restaurant_floors.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    color: Mapped[str | None] = mapped_column(String(20), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class DiningTable(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "dining_tables"
    __table_args__ = (
        UniqueConstraint("branch_id", "table_code", name="uq_dining_tables_branch_code"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_dining_tables_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_dining_tables_branch_floor", "branch_id", "floor_id", "is_active"),
        Index("ix_dining_tables_branch_status", "branch_id", "operational_status"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    floor_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("restaurant_floors.id", ondelete="RESTRICT"), nullable=False
    )
    section_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("restaurant_sections.id", ondelete="SET NULL"), nullable=True
    )
    table_code: Mapped[str] = mapped_column(String(40), nullable=False)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    table_type: Mapped[str] = mapped_column(String(30), nullable=False, default="STANDARD")
    capacity_min: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    capacity_max: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    shape: Mapped[str] = mapped_column(String(20), nullable=False, default="RECTANGLE")
    position_x: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=0)
    position_y: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=0)
    width: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=100)
    height: Mapped[Decimal] = mapped_column(Numeric(10, 2), nullable=False, default=70)
    rotation: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False, default=0)
    operational_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="AVAILABLE"
    )
    held_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class TableStatusHistory(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "table_status_history"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_status_history_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_table_status_history_table_time", "table_id", "changed_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    table_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_tables.id", ondelete="CASCADE"), nullable=False
    )
    previous_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    new_status: Mapped[str] = mapped_column(String(30), nullable=False)
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    related_session_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    related_reservation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    changed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    changed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class Reservation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "reservations"
    __table_args__ = (
        UniqueConstraint(
            "branch_id", "reservation_reference", name="uq_reservations_branch_ref"
        ),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_reservations_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_reservations_branch_datetime", "branch_id", "reservation_at"),
        Index("ix_reservations_branch_status_datetime", "branch_id", "status", "reservation_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    reservation_reference: Mapped[str] = mapped_column(String(40), nullable=False)
    guest_name: Mapped[str] = mapped_column(String(150), nullable=False)
    guest_phone: Mapped[str | None] = mapped_column(String(30), nullable=True)
    guest_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    party_size: Mapped[int] = mapped_column(Integer, nullable=False)
    reservation_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    estimated_duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=90)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="PENDING")
    guest_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    internal_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(30), nullable=False, default="STAFF")
    checked_in_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    seated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)


class ReservationTableAssignment(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "reservation_table_assignments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_res_table_assign_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_reservation_assignment_reservation", "reservation_id"),
        Index("ix_reservation_assignment_table", "table_id", "assignment_status"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    reservation_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reservations.id", ondelete="CASCADE"), nullable=False
    )
    table_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_tables.id", ondelete="CASCADE"), nullable=False
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    assigned_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    assignment_status: Mapped[str] = mapped_column(String(20), nullable=False, default="ACTIVE")


class DiningSession(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "dining_sessions"
    __table_args__ = (
        UniqueConstraint("branch_id", "session_reference", name="uq_dining_sessions_branch_ref"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_dining_sessions_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_dining_sessions_branch_status", "branch_id", "session_status"),
        Index("ix_dining_sessions_branch_opened", "branch_id", "opened_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    session_reference: Mapped[str] = mapped_column(String(40), nullable=False)
    reservation_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("reservations.id", ondelete="SET NULL"), nullable=True
    )
    party_size: Mapped[int] = mapped_column(Integer, nullable=False)
    guest_name: Mapped[str | None] = mapped_column(String(150), nullable=True)
    session_status: Mapped[str] = mapped_column(String(20), nullable=False, default="OPEN")
    opened_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    seated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    billing_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    opened_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    closed_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class DiningSessionTable(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "dining_session_tables"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_session_tables_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_session_tables_session", "session_id"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_sessions.id", ondelete="CASCADE"), nullable=False
    )
    table_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_tables.id", ondelete="RESTRICT"), nullable=False
    )
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    assignment_reason: Mapped[str | None] = mapped_column(String(100), nullable=True)
    is_primary: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class TableTransfer(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "table_transfers"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_transfers_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_table_transfers_session", "session_id"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_sessions.id", ondelete="CASCADE"), nullable=False
    )
    source_table_ids: Mapped[list[Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    destination_table_ids: Mapped[list[Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    reason: Mapped[str | None] = mapped_column(String(255), nullable=True)
    transferred_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    transferred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class TableStaffAssignment(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "table_staff_assignments"
    __table_args__ = (
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_staff_assign_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_table_staff_branch_table", "branch_id", "table_id"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    table_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_tables.id", ondelete="CASCADE"), nullable=False
    )
    staff_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    session_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("dining_sessions.id", ondelete="SET NULL"), nullable=True
    )
    assignment_role: Mapped[str] = mapped_column(String(30), nullable=False, default="SERVER")
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    assigned_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)


class TableQRAssignment(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "table_qr_assignments"
    __table_args__ = (
        UniqueConstraint("public_table_token", name="uq_table_qr_public_token"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_qr_assign_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_table_qr_table", "table_id", "revoked_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    table_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("dining_tables.id", ondelete="CASCADE"), nullable=False
    )
    qr_code_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("restaurant_qr_codes.id", ondelete="CASCADE"), nullable=False
    )
    public_table_token: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    assigned_by: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
