"""Create Phase 08 ordering and cart management tables with composite tenant FKs and RLS."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0016_phase08_ordering"
down_revision: str | None = "0015_phase07_table_operations"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TENANT_TABLES = (
    "customer_carts",
    "cart_items",
    "cart_item_customizations",
    "orders",
    "order_items",
    "order_item_customizations",
    "order_price_breakdowns",
    "order_fulfillment_details",
    "order_delivery_addresses",
    "order_status_history",
    "order_modifications",
    "order_idempotency_records",
)


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
    ts_now = sa.text("CURRENT_TIMESTAMP")

    op.create_table(
        "customer_carts",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("customer_id", uuid_type, nullable=True),
        sa.Column("guest_session_hash", sa.String(128), nullable=True),
        sa.Column("cart_status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("locale", sa.String(20), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("converted_order_id", uuid_type, nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_customer_carts_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_carts_branch_status", "customer_carts", ["branch_id", "cart_status"])
    op.create_index("ix_carts_customer", "customer_carts", ["customer_id", "updated_at"])
    op.create_index("ix_carts_guest_hash", "customer_carts", ["guest_session_hash"])

    op.create_table(
        "cart_items",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "cart_id",
            uuid_type,
            sa.ForeignKey("customer_carts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("product_id", uuid_type, nullable=False),
        sa.Column("product_name_snapshot", sa.String(200), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("special_instructions", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.CheckConstraint("quantity > 0", name="ck_cart_items_qty"),
    )
    op.create_index("ix_cart_items_cart", "cart_items", ["cart_id"])

    op.create_table(
        "cart_item_customizations",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "cart_item_id",
            uuid_type,
            sa.ForeignKey("cart_items.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("customization_type", sa.String(20), nullable=False),
        sa.Column("source_option_id", uuid_type, nullable=False),
        sa.Column("option_name_snapshot", sa.String(200), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
    )
    op.create_index("ix_cart_customizations_item", "cart_item_customizations", ["cart_item_id"])

    op.create_table(
        "orders",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("order_number", sa.String(40), nullable=False),
        sa.Column("customer_id", uuid_type, nullable=True),
        sa.Column("guest_session_hash", sa.String(128), nullable=True),
        sa.Column("tracking_token_hash", sa.String(128), nullable=True),
        sa.Column("order_type", sa.String(20), nullable=False),
        sa.Column("order_status", sa.String(30), nullable=False, server_default="SUBMITTED"),
        sa.Column("payment_status", sa.String(30), nullable=False, server_default="PENDING"),
        sa.Column(
            "fulfillment_status", sa.String(30), nullable=False, server_default="NOT_STARTED"
        ),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("subtotal_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("discount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("tax_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("service_charge_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("delivery_fee_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("packaging_fee_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("grand_total_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("table_id", uuid_type, nullable=True),
        sa.Column("dining_session_id", uuid_type, nullable=True),
        sa.Column("reservation_id", uuid_type, nullable=True),
        sa.Column("customer_name", sa.String(150), nullable=True),
        sa.Column("customer_phone", sa.String(30), nullable=True),
        sa.Column("customer_email", sa.String(255), nullable=True),
        sa.Column("customer_notes", sa.Text(), nullable=True),
        sa.Column("internal_notes", sa.Text(), nullable=True),
        sa.Column(
            "submitted_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now
        ),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("branch_id", "order_number", name="uq_orders_branch_number"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_orders_branch_tenant",
            ondelete="RESTRICT",
        ),
    )
    op.create_index(
        "ix_orders_branch_status_time", "orders", ["branch_id", "order_status", "submitted_at"]
    )
    op.create_index("ix_orders_customer_time", "orders", ["customer_id", "submitted_at"])
    op.create_index("ix_orders_session", "orders", ["dining_session_id"])
    op.create_index("ix_orders_tracking_hash", "orders", ["tracking_token_hash"])

    op.create_table(
        "order_items",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("source_product_id", uuid_type, nullable=False),
        sa.Column("product_name", sa.String(200), nullable=False),
        sa.Column("product_description", sa.Text(), nullable=True),
        sa.Column("sku_snapshot", sa.String(100), nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("base_unit_price_minor", sa.BigInteger(), nullable=False),
        sa.Column("customization_total_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("final_unit_price_minor", sa.BigInteger(), nullable=False),
        sa.Column("line_subtotal_minor", sa.BigInteger(), nullable=False),
        sa.Column("tax_rate_bps", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tax_amount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )
    op.create_index("ix_order_items_order", "order_items", ["order_id"])

    op.create_table(
        "order_item_customizations",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_item_id",
            uuid_type,
            sa.ForeignKey("order_items.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("customization_type", sa.String(20), nullable=False),
        sa.Column("source_option_id", uuid_type, nullable=False),
        sa.Column("option_name", sa.String(200), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("unit_price_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("total_price_minor", sa.BigInteger(), nullable=False, server_default="0"),
    )
    op.create_index("ix_order_item_cust_item", "order_item_customizations", ["order_item_id"])

    op.create_table(
        "order_price_breakdowns",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("calculation_type", sa.String(40), nullable=False),
        sa.Column("description", sa.String(255), nullable=True),
        sa.Column("taxable_base_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("rate_bps", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("calculation_metadata", json_type, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )
    op.create_index("ix_order_price_breakdowns_order", "order_price_breakdowns", ["order_id"])

    op.create_table(
        "order_fulfillment_details",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_id",
            uuid_type,
            sa.ForeignKey("orders.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("fulfillment_type", sa.String(20), nullable=False),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("promised_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pickup_reference", sa.String(60), nullable=True),
        sa.Column("delivery_instructions", sa.Text(), nullable=True),
        sa.Column(
            "fulfillment_status", sa.String(30), nullable=False, server_default="NOT_STARTED"
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "order_delivery_addresses",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_id",
            uuid_type,
            sa.ForeignKey("orders.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("recipient_name", sa.String(150), nullable=False),
        sa.Column("recipient_phone", sa.String(30), nullable=False),
        sa.Column("address_line_1", sa.String(255), nullable=False),
        sa.Column("address_line_2", sa.String(255), nullable=True),
        sa.Column("locality", sa.String(150), nullable=True),
        sa.Column("city", sa.String(100), nullable=False),
        sa.Column("state", sa.String(100), nullable=True),
        sa.Column("postal_code", sa.String(20), nullable=True),
        sa.Column("country_code", sa.String(2), nullable=False, server_default="IN"),
        sa.Column("delivery_latitude", sa.Numeric(10, 7), nullable=True),
        sa.Column("delivery_longitude", sa.Numeric(10, 7), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "order_status_history",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("previous_status", sa.String(30), nullable=True),
        sa.Column("new_status", sa.String(30), nullable=False),
        sa.Column("reason", sa.String(255), nullable=True),
        sa.Column("actor_id", uuid_type, nullable=True),
        sa.Column("actor_type", sa.String(20), nullable=False, server_default="SYSTEM"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )
    op.create_index(
        "ix_order_status_history_order", "order_status_history", ["order_id", "created_at"]
    )

    op.create_table(
        "order_modifications",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("modification_type", sa.String(30), nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("requested_by", uuid_type, nullable=True),
        sa.Column("approved_by", uuid_type, nullable=True),
        sa.Column("previous_total_minor", sa.BigInteger(), nullable=False),
        sa.Column("new_total_minor", sa.BigInteger(), nullable=False),
        sa.Column("adjustment_total_minor", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_order_modifications_order", "order_modifications", ["order_id"])

    op.create_table(
        "order_idempotency_records",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("idempotency_key_hash", sa.String(128), nullable=False),
        sa.Column("request_fingerprint", sa.String(128), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="PROCESSING"),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("response_status", sa.Integer(), nullable=True),
        sa.Column("response_snapshot", json_type, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "branch_id", "idempotency_key_hash", name="uq_order_idempotency_branch_key"
        ),
    )
    op.create_index("ix_order_idempotency_expiry", "order_idempotency_records", ["expires_at"])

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
