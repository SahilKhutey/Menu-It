"""Create Phase 11 customer experience and engagement tables."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0019_phase11_customer_experience"
down_revision: str | None = "0018_phase10_kitchen_fulfillment"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
    ts_now = sa.text("CURRENT_TIMESTAMP")

    op.create_table(
        "customer_profiles",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("preferred_channel", sa.String(20), nullable=False, server_default="DINE_IN"),
        sa.Column("dietary_preferences", json_type, nullable=False, server_default="[]"),
        sa.Column("allergens", json_type, nullable=False, server_default="[]"),
        sa.Column("default_language", sa.String(16), nullable=False, server_default="en-US"),
        sa.Column("default_currency", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("birth_month", sa.Integer(), nullable=True),
        sa.Column("birth_day", sa.Integer(), nullable=True),
        sa.Column("last_active_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("user_id", name="uq_customer_profiles_user"),
    )

    op.create_table(
        "customer_addresses",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("label", sa.String(60), nullable=False, server_default="Home"),
        sa.Column("recipient_name", sa.String(150), nullable=False),
        sa.Column("phone_number", sa.String(32), nullable=False),
        sa.Column("line1", sa.String(255), nullable=False),
        sa.Column("line2", sa.String(255), nullable=True),
        sa.Column("city", sa.String(100), nullable=False),
        sa.Column("state", sa.String(100), nullable=True),
        sa.Column("postal_code", sa.String(30), nullable=False),
        sa.Column("country_code", sa.String(2), nullable=False, server_default="IN"),
        sa.Column("delivery_instructions", sa.Text(), nullable=True),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )
    op.create_index("ix_customer_addresses_user", "customer_addresses", ["user_id", "is_default"])

    op.create_table(
        "customer_consents",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "organization_id",
            uuid_type,
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=True,
        ),
        sa.Column("consent_type", sa.String(40), nullable=False),
        sa.Column("granted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("granted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("source", sa.String(40), nullable=False, server_default="WEB"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("user_id", "organization_id", "consent_type", name="uq_customer_consent"),
    )

    op.create_table(
        "customer_favorites",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("target_type", sa.String(20), nullable=False),
        sa.Column("target_id", uuid_type, nullable=False),
        sa.Column("notes", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("user_id", "target_type", "target_id", name="uq_customer_favorite"),
    )

    op.create_table(
        "reviews",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=True),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="SET NULL"), nullable=True
        ),
        sa.Column("product_id", uuid_type, nullable=True),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(160), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.Column("is_verified_purchase", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("moderation_status", sa.String(20), nullable=False, server_default="PUBLISHED"),
        sa.Column("staff_reply", sa.Text(), nullable=True),
        sa.Column("staff_replied_by", uuid_type, nullable=True),
        sa.Column("staff_replied_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("helpful_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_reviews_restaurant_tenant",
            ondelete="CASCADE",
        ),
    )

    op.create_table(
        "rating_aggregates",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("target_type", sa.String(20), nullable=False),
        sa.Column("target_id", uuid_type, nullable=False),
        sa.Column("review_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("average_rating", sa.Numeric(3, 2), nullable=False, server_default="0.00"),
        sa.Column("rating_1_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("rating_2_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("rating_3_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("rating_4_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("rating_5_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("target_type", "target_id", name="uq_rating_aggregates_target"),
    )

    op.create_table(
        "loyalty_programs",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("name", sa.String(120), nullable=False, server_default="Rewards Club"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column(
            "points_per_currency_unit", sa.Numeric(10, 2), nullable=False, server_default="1.00"
        ),
        sa.Column("currency_unit_minor", sa.BigInteger(), nullable=False, server_default="100"),
        sa.Column(
            "redemption_value_minor_per_point", sa.BigInteger(), nullable=False, server_default="100"
        ),
        sa.Column("min_redeem_points", sa.Integer(), nullable=False, server_default="50"),
        sa.Column("expiry_days", sa.Integer(), nullable=True),
        sa.Column("tiers_config", json_type, nullable=False, server_default="[]"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("restaurant_id", name="uq_loyalty_programs_restaurant"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_loyalty_programs_restaurant_tenant",
            ondelete="CASCADE",
        ),
    )

    op.create_table(
        "loyalty_accounts",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "program_id",
            uuid_type,
            sa.ForeignKey("loyalty_programs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("points_balance", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("lifetime_points_earned", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("tier_name", sa.String(40), nullable=False, server_default="BRONZE"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("program_id", "user_id", name="uq_loyalty_accounts_program_user"),
    )

    op.create_table(
        "loyalty_transactions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "account_id",
            uuid_type,
            sa.ForeignKey("loyalty_accounts.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("user_id", uuid_type, nullable=False),
        sa.Column("transaction_type", sa.String(20), nullable=False),
        sa.Column("points_delta", sa.BigInteger(), nullable=False),
        sa.Column("balance_after", sa.BigInteger(), nullable=False),
        sa.Column("order_id", uuid_type, nullable=True),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("idempotency_key", sa.String(128), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("idempotency_key", name="uq_loyalty_tx_idempotency"),
    )

    op.create_table(
        "promotions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("discount_type", sa.String(30), nullable=False),
        sa.Column("discount_value", sa.BigInteger(), nullable=False),
        sa.Column("max_discount_minor", sa.BigInteger(), nullable=True),
        sa.Column("min_order_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("applicable_channels", json_type, nullable=False, server_default="[]"),
        sa.Column("max_total_uses", sa.Integer(), nullable=True),
        sa.Column("max_uses_per_customer", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("current_uses", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("restaurant_id", "code", name="uq_promotions_restaurant_code"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_promotions_restaurant_tenant",
            ondelete="CASCADE",
        ),
    )

    op.create_table(
        "promotion_redemptions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "promotion_id",
            uuid_type,
            sa.ForeignKey("promotions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("user_id", uuid_type, nullable=True),
        sa.Column("order_id", uuid_type, nullable=True),
        sa.Column("discount_applied_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(20), nullable=False, server_default="REDEEMED"),
        sa.Column("redeemed_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "notification_preferences",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("order_updates_in_app", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("order_updates_email", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("order_updates_push", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("promotions_email", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("promotions_push", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("loyalty_updates_in_app", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("quiet_hours_start", sa.String(5), nullable=True),
        sa.Column("quiet_hours_end", sa.String(5), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("user_id", name="uq_notification_preferences_user"),
    )

    op.create_table(
        "support_tickets",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=True),
        sa.Column(
            "user_id", uuid_type, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("order_id", uuid_type, nullable=True),
        sa.Column("ticket_number", sa.String(40), nullable=False),
        sa.Column("category", sa.String(40), nullable=False, server_default="GENERAL"),
        sa.Column("priority", sa.String(20), nullable=False, server_default="NORMAL"),
        sa.Column("status", sa.String(30), nullable=False, server_default="OPEN"),
        sa.Column("subject", sa.String(200), nullable=False),
        sa.Column("assigned_staff_user_id", uuid_type, nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("restaurant_id", "ticket_number", name="uq_support_tickets_number"),
    )

    op.create_table(
        "support_ticket_messages",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "ticket_id",
            uuid_type,
            sa.ForeignKey("support_tickets.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sender_user_id", uuid_type, nullable=False),
        sa.Column("sender_role", sa.String(20), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("is_internal_note", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "customer_engagement_daily",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("metric_date", sa.Date(), nullable=False),
        sa.Column("active_customers", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("new_customers", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("returning_customers", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("repeat_orders", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("reviews_submitted", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("avg_rating", sa.Numeric(3, 2), nullable=False, server_default="0.00"),
        sa.Column("points_earned", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("points_redeemed", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("promotions_redeemed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tickets_opened", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("tickets_resolved", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("restaurant_id", "metric_date", name="uq_engagement_daily_rest_date"),
    )


def downgrade() -> None:
    for tbl in (
        "customer_engagement_daily",
        "support_ticket_messages",
        "support_tickets",
        "notification_preferences",
        "promotion_redemptions",
        "promotions",
        "loyalty_transactions",
        "loyalty_accounts",
        "loyalty_programs",
        "rating_aggregates",
        "reviews",
        "customer_favorites",
        "customer_consents",
        "customer_addresses",
        "customer_profiles",
    ):
        op.drop_table(tbl)
