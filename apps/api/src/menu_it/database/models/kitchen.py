"""Phase 10 Kitchen & Order Fulfillment ORM models."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from menu_it.database.base import Base
from menu_it.database.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class KitchenConfiguration(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "kitchen_configurations"
    __table_args__ = (
        UniqueConstraint("branch_id", name="uq_kitchen_config_branch"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_kitchen_config_branch_tenant",
            ondelete="CASCADE",
        ),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    default_priority: Mapped[str] = mapped_column(String(20), nullable=False, default="normal")
    queue_strategy: Mapped[str] = mapped_column(
        String(30), nullable=False, default="priority_then_time"
    )
    default_preparation_buffer_seconds: Mapped[int] = mapped_column(
        Integer, nullable=False, default=120
    )


class KitchenStation(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "kitchen_stations"
    __table_args__ = (
        UniqueConstraint("branch_id", "code", name="uq_kitchen_stations_branch_code"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_kitchen_stations_branch_tenant",
            ondelete="CASCADE",
        ),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    code: Mapped[str] = mapped_column(String(40), nullable=False)
    station_type: Mapped[str] = mapped_column(String(40), nullable=False, default="HOT_KITCHEN")
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    display_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_default: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class KitchenStationRoute(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "kitchen_station_routes"

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False, index=True)
    station_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("kitchen_stations.id", ondelete="CASCADE"), nullable=False
    )
    product_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    category_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    default_prep_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=300)


class KitchenTicket(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "kitchen_tickets"
    __table_args__ = (
        UniqueConstraint("order_id", name="uq_kitchen_tickets_order"),
        UniqueConstraint("branch_id", "ticket_number", name="uq_kitchen_tickets_branch_num"),
        ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_kitchen_tickets_branch_tenant",
            ondelete="CASCADE",
        ),
        Index("ix_kitchen_queue", "branch_id", "status", "priority", "queued_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    restaurant_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    order_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
    )
    ticket_number: Mapped[str] = mapped_column(String(40), nullable=False)
    fulfillment_type: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="queued")
    priority: Mapped[str] = mapped_column(String(20), nullable=False, default="normal")
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    queued_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ready_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    estimated_ready_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class KitchenTicketItem(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    __tablename__ = "kitchen_ticket_items"
    __table_args__ = (Index("ix_kitchen_items_ticket_status", "ticket_id", "status"),)

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    ticket_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("kitchen_tickets.id", ondelete="CASCADE"), nullable=False
    )
    order_item_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    product_name_snapshot: Mapped[str] = mapped_column(String(255), nullable=False)
    modifiers_snapshot: Mapped[list[Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"), nullable=False, default=list
    )
    special_instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    completed_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="queued")
    station_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("kitchen_stations.id", ondelete="SET NULL"), nullable=True
    )
    preparation_seconds: Mapped[int] = mapped_column(Integer, nullable=False, default=300)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ready_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class KitchenStaffAssignment(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "kitchen_staff_assignments"
    __table_args__ = (
        Index("ix_kitchen_assignments_staff", "branch_id", "staff_user_id", "status"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    staff_user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    station_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("kitchen_stations.id", ondelete="SET NULL"), nullable=True
    )
    ticket_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("kitchen_tickets.id", ondelete="SET NULL"), nullable=True
    )
    ticket_item_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("kitchen_ticket_items.id", ondelete="SET NULL"), nullable=True
    )
    assignment_type: Mapped[str] = mapped_column(String(20), nullable=False, default="STATION")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="active")
    assigned_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
    released_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class KitchenStatusHistory(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "kitchen_status_history"
    __table_args__ = (
        Index("ix_kitchen_history_resource", "resource_type", "resource_id", "occurred_at"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    resource_type: Mapped[str] = mapped_column(String(30), nullable=False)
    resource_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    previous_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    new_status: Mapped[str] = mapped_column(String(30), nullable=False)
    actor_user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), nullable=True)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(30), nullable=False, default="dashboard")
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class KitchenFulfillmentRecord(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "kitchen_fulfillment_records"
    __table_args__ = (
        UniqueConstraint("order_id", "fulfillment_type", name="uq_kitchen_fulfillment_order_type"),
    )

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    branch_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    order_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
    )
    fulfillment_type: Mapped[str] = mapped_column(String(20), nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="COMPLETED")
    handed_over_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    handoff_reference: Mapped[str | None] = mapped_column(String(100), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    handed_over_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )


class KitchenEventInbox(UUIDPrimaryKeyMixin, Base):
    __tablename__ = "kitchen_event_inbox"
    __table_args__ = (UniqueConstraint("source", "event_id", name="uq_kitchen_inbox_source_evt"),)

    organization_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    source: Mapped[str] = mapped_column(String(40), nullable=False)
    event_id: Mapped[str] = mapped_column(String(150), nullable=False)
    processed_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=text("CURRENT_TIMESTAMP")
    )
