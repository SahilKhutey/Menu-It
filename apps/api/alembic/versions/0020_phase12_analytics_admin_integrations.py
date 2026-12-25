"""Create Phase 12 analytics, platform admin, integrations, webhooks, exports, and audit tables."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0020_phase12_analytics_admin_integrations"
down_revision: str | None = "0019_phase11_customer_experience"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
    ts_now = sa.text("CURRENT_TIMESTAMP")

    op.create_table(
        "fact_sales",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("order_id", uuid_type, nullable=False),
        sa.Column("order_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("business_date", sa.Date(), nullable=False),
        sa.Column("order_type", sa.String(20), nullable=False),
        sa.Column("order_status", sa.String(30), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("subtotal_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("discount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("tax_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("delivery_fee_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("total_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("refunded_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("source_version", sa.BigInteger(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("order_id", name="uq_fact_sales_order"),
    )
    op.create_index("ix_fact_sales_org_date", "fact_sales", ["organization_id", "business_date"])

    op.create_table(
        "fact_product_sales",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("order_id", uuid_type, nullable=False),
        sa.Column("order_item_id", uuid_type, nullable=False),
        sa.Column("product_id", uuid_type, nullable=False),
        sa.Column("product_name_snapshot", sa.String(200), nullable=False),
        sa.Column("category_id_snapshot", uuid_type, nullable=True),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price_minor", sa.BigInteger(), nullable=False),
        sa.Column("gross_minor", sa.BigInteger(), nullable=False),
        sa.Column("discount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("refunded_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("net_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("business_date", sa.Date(), nullable=False),
        sa.UniqueConstraint("order_item_id", name="uq_fact_product_sales_item"),
    )

    op.create_table(
        "fact_orders",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("order_id", uuid_type, nullable=False),
        sa.Column("customer_id", uuid_type, nullable=True),
        sa.Column("order_type", sa.String(20), nullable=False),
        sa.Column("order_status", sa.String(30), nullable=False),
        sa.Column("payment_status", sa.String(30), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("preparation_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("fulfilled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("business_date", sa.Date(), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("total_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("source_version", sa.BigInteger(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("order_id", name="uq_fact_orders_order"),
    )

    op.create_table(
        "fact_customer_activity",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("customer_key", sa.String(128), nullable=False),
        sa.Column("activity_type", sa.String(40), nullable=False),
        sa.Column("activity_date", sa.Date(), nullable=False),
        sa.Column("order_id", uuid_type, nullable=True),
        sa.Column("order_value_minor", sa.BigInteger(), nullable=True),
        sa.Column("currency_code", sa.String(3), nullable=True),
        sa.Column("source_event_id", uuid_type, nullable=False),
        sa.UniqueConstraint("source_event_id", name="uq_fact_customer_activity_event"),
    )

    op.create_table(
        "customer_cohort_aggregates",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("cohort_month", sa.String(7), nullable=False),
        sa.Column("activity_month", sa.String(7), nullable=False),
        sa.Column("cohort_size", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("retained_customers", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("retention_rate", sa.Numeric(5, 2), nullable=False, server_default="0.00"),
        sa.Column("calculated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint(
            "restaurant_id", "cohort_month", "activity_month", name="uq_cohort_rest_months"
        ),
    )

    op.create_table(
        "tenant_usage_records",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("metric_key", sa.String(64), nullable=False),
        sa.Column("usage_value", sa.BigInteger(), nullable=False),
        sa.Column("period_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("period_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("source", sa.String(64), nullable=False),
        sa.Column("dedup_key", sa.String(128), nullable=False),
        sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("dedup_key", name="uq_tenant_usage_dedup"),
    )

    op.create_table(
        "platform_incidents",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("severity", sa.String(20), nullable=False, server_default="MEDIUM"),
        sa.Column("status", sa.String(30), nullable=False, server_default="OPEN"),
        sa.Column("component", sa.String(64), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("opened_by", uuid_type, nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "integration_providers",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("provider_key", sa.String(64), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("adapter_key", sa.String(64), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.Column("supported_features", json_type, nullable=False, server_default="[]"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("provider_key", name="uq_integration_providers_key"),
    )

    op.create_table(
        "tenant_integrations",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "provider_id",
            uuid_type,
            sa.ForeignKey("integration_providers.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("connection_name", sa.String(120), nullable=False),
        sa.Column("connection_status", sa.String(30), nullable=False, server_default="CONNECTED"),
        sa.Column("external_account_id", sa.String(128), nullable=True),
        sa.Column("credential_reference", sa.String(255), nullable=True),
        sa.Column("configuration", json_type, nullable=False, server_default="{}"),
        sa.Column("connected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "integration_sync_jobs",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "tenant_integration_id",
            uuid_type,
            sa.ForeignKey("tenant_integrations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("operation", sa.String(64), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="COMPLETED"),
        sa.Column("idempotency_key", sa.String(128), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("error_code", sa.String(64), nullable=True),
        sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("idempotency_key", name="uq_integration_sync_idempotency"),
    )

    op.create_table(
        "integration_sync_logs",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "sync_job_id",
            uuid_type,
            sa.ForeignKey("integration_sync_jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("direction", sa.String(20), nullable=False, server_default="OUTBOUND"),
        sa.Column("external_reference", sa.String(128), nullable=True),
        sa.Column("request_summary", sa.Text(), nullable=True),
        sa.Column("response_summary", sa.Text(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "webhook_endpoints",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("target_url", sa.String(512), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.Column("signing_secret_reference", sa.String(255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "webhook_endpoint_events",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "endpoint_id",
            uuid_type,
            sa.ForeignKey("webhook_endpoints.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_type", sa.String(120), nullable=False),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.UniqueConstraint("endpoint_id", "event_type", name="uq_webhook_ep_event"),
    )

    op.create_table(
        "webhook_deliveries",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "endpoint_id",
            uuid_type,
            sa.ForeignKey("webhook_endpoints.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("event_id", uuid_type, nullable=False),
        sa.Column("event_type", sa.String(120), nullable=False),
        sa.Column("attempt_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("status", sa.String(20), nullable=False, server_default="PENDING"),
        sa.Column("response_code", sa.Integer(), nullable=True),
        sa.Column("response_summary", sa.Text(), nullable=True),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "webhook_delivery_attempts",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "delivery_id",
            uuid_type,
            sa.ForeignKey("webhook_deliveries.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("attempt_number", sa.Integer(), nullable=False),
        sa.Column("request_timestamp", sa.DateTime(timezone=True), nullable=False),
        sa.Column("response_code", sa.Integer(), nullable=True),
        sa.Column("duration_ms", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("failure_class", sa.String(40), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "report_export_jobs",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=True),
        sa.Column("requested_by", uuid_type, nullable=False),
        sa.Column("report_type", sa.String(64), nullable=False),
        sa.Column("format", sa.String(16), nullable=False),
        sa.Column("filters", json_type, nullable=False, server_default="{}"),
        sa.Column("status", sa.String(20), nullable=False, server_default="COMPLETED"),
        sa.Column("file_reference", sa.String(512), nullable=True),
        sa.Column("content_text", sa.Text(), nullable=True),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("row_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "report_export_audit",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "export_job_id",
            uuid_type,
            sa.ForeignKey("report_export_jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("actor_user_id", uuid_type, nullable=False),
        sa.Column("action", sa.String(40), nullable=False),
        sa.Column("reason", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "audit_event_changes",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("audit_event_id", uuid_type, nullable=False),
        sa.Column("field_name", sa.String(100), nullable=False),
        sa.Column("previous_value_redacted", sa.Text(), nullable=True),
        sa.Column("new_value_redacted", sa.Text(), nullable=True),
    )

    op.create_table(
        "compliance_data_requests",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=True),
        sa.Column("subject_user_id", uuid_type, nullable=False),
        sa.Column("request_type", sa.String(30), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="OPEN"),
        sa.Column("requested_by", uuid_type, nullable=False),
        sa.Column("reason", sa.Text(), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )


def downgrade() -> None:
    for tbl in (
        "compliance_data_requests",
        "audit_event_changes",
        "report_export_audit",
        "report_export_jobs",
        "webhook_delivery_attempts",
        "webhook_deliveries",
        "webhook_endpoint_events",
        "webhook_endpoints",
        "integration_sync_logs",
        "integration_sync_jobs",
        "tenant_integrations",
        "integration_providers",
        "platform_incidents",
        "tenant_usage_records",
        "customer_cohort_aggregates",
        "fact_customer_activity",
        "fact_orders",
        "fact_product_sales",
        "fact_sales",
    ):
        op.drop_table(tbl)
