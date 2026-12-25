"""Create Phase 10 kitchen and order fulfillment tables with composite tenant FKs and RLS."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0018_phase10_kitchen_fulfillment"
down_revision: str | None = "0017_phase09_payments_billing"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TENANT_TABLES = (
    "kitchen_configurations",
    "kitchen_stations",
    "kitchen_station_routes",
    "kitchen_tickets",
    "kitchen_ticket_items",
    "kitchen_staff_assignments",
    "kitchen_status_history",
    "kitchen_fulfillment_records",
    "kitchen_event_inbox",
)


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
    ts_now = sa.text("CURRENT_TIMESTAMP")

    op.create_table(
        "kitchen_configurations",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("is_enabled", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("default_priority", sa.String(20), nullable=False, server_default="normal"),
        sa.Column(
            "queue_strategy", sa.String(30), nullable=False, server_default="priority_then_time"
        ),
        sa.Column(
            "default_preparation_buffer_seconds",
            sa.Integer(),
            nullable=False,
            server_default="120",
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("branch_id", name="uq_kitchen_config_branch"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_kitchen_config_branch_tenant",
            ondelete="CASCADE",
        ),
    )

    op.create_table(
        "kitchen_stations",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("station_type", sa.String(40), nullable=False, server_default="HOT_KITCHEN"),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("branch_id", "code", name="uq_kitchen_stations_branch_code"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_kitchen_stations_branch_tenant",
            ondelete="CASCADE",
        ),
    )

    op.create_table(
        "kitchen_station_routes",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "station_id",
            uuid_type,
            sa.ForeignKey("kitchen_stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("product_id", uuid_type, nullable=True),
        sa.Column("category_id", uuid_type, nullable=True),
        sa.Column("default_prep_seconds", sa.Integer(), nullable=False, server_default="300"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "kitchen_tickets",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "order_id",
            uuid_type,
            sa.ForeignKey("orders.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("ticket_number", sa.String(40), nullable=False),
        sa.Column("fulfillment_type", sa.String(20), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="queued"),
        sa.Column("priority", sa.String(20), nullable=False, server_default="normal"),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("queued_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("estimated_ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("order_id", name="uq_kitchen_tickets_order"),
        sa.UniqueConstraint("branch_id", "ticket_number", name="uq_kitchen_tickets_branch_num"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_kitchen_tickets_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index(
        "ix_kitchen_queue", "kitchen_tickets", ["branch_id", "status", "priority", "queued_at"]
    )

    op.create_table(
        "kitchen_ticket_items",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "ticket_id",
            uuid_type,
            sa.ForeignKey("kitchen_tickets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("order_item_id", uuid_type, nullable=False),
        sa.Column("product_name_snapshot", sa.String(255), nullable=False),
        sa.Column("modifiers_snapshot", json_type, nullable=False, server_default="[]"),
        sa.Column("special_instructions", sa.Text(), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("completed_quantity", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(30), nullable=False, server_default="queued"),
        sa.Column(
            "station_id",
            uuid_type,
            sa.ForeignKey("kitchen_stations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("preparation_seconds", sa.Integer(), nullable=False, server_default="300"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.CheckConstraint("quantity > 0", name="ck_kitchen_items_qty"),
        sa.CheckConstraint(
            "completed_quantity >= 0 AND completed_quantity <= quantity",
            name="ck_kitchen_items_completed_qty",
        ),
    )
    op.create_index(
        "ix_kitchen_items_ticket_status", "kitchen_ticket_items", ["ticket_id", "status"]
    )

    op.create_table(
        "kitchen_staff_assignments",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "staff_user_id",
            uuid_type,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "station_id",
            uuid_type,
            sa.ForeignKey("kitchen_stations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "ticket_id",
            uuid_type,
            sa.ForeignKey("kitchen_tickets.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column(
            "ticket_item_id",
            uuid_type,
            sa.ForeignKey("kitchen_ticket_items.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("assignment_type", sa.String(20), nullable=False, server_default="STATION"),
        sa.Column("status", sa.String(20), nullable=False, server_default="active"),
        sa.Column("assigned_by", uuid_type, nullable=False),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        "ix_kitchen_assignments_staff",
        "kitchen_staff_assignments",
        ["branch_id", "staff_user_id", "status"],
    )

    op.create_table(
        "kitchen_status_history",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("resource_type", sa.String(30), nullable=False),
        sa.Column("resource_id", uuid_type, nullable=False),
        sa.Column("previous_status", sa.String(30), nullable=True),
        sa.Column("new_status", sa.String(30), nullable=False),
        sa.Column("actor_user_id", uuid_type, nullable=True),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("source", sa.String(30), nullable=False, server_default="dashboard"),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )
    op.create_index(
        "ix_kitchen_history_resource",
        "kitchen_status_history",
        ["resource_type", "resource_id", "occurred_at"],
    )

    op.create_table(
        "kitchen_fulfillment_records",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("fulfillment_type", sa.String(20), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="COMPLETED"),
        sa.Column("handed_over_by", uuid_type, nullable=False),
        sa.Column("handoff_reference", sa.String(100), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "handed_over_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now
        ),
        sa.UniqueConstraint(
            "order_id", "fulfillment_type", name="uq_kitchen_fulfillment_order_type"
        ),
    )

    op.create_table(
        "kitchen_event_inbox",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("source", sa.String(40), nullable=False),
        sa.Column("event_id", sa.String(150), nullable=False),
        sa.Column(
            "processed_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now
        ),
        sa.UniqueConstraint("source", "event_id", name="uq_kitchen_inbox_source_evt"),
    )

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        for tbl in _TENANT_TABLES:
            op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
            op.execute(f"ALTER TABLE {tbl} FORCE ROW LEVEL SECURITY;")
            op.execute(
                f"""
                CREATE POLICY tenant_isolation_{tbl} ON {tbl}
                USING (
                    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
                )
                WITH CHECK (
                    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
                );
                """
            )


def downgrade() -> None:
    bind = op.get_bind()
    for tbl in reversed(_TENANT_TABLES):
        if bind.dialect.name == "postgresql":
            op.execute(f"DROP POLICY IF EXISTS tenant_isolation_{tbl} ON {tbl};")
            op.execute(f"ALTER TABLE {tbl} DISABLE ROW LEVEL SECURITY;")
        op.drop_table(tbl)
