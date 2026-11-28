"""Create Phase 09 payments, billing, tax, invoice, ledger, reconciliation, and SaaS tables."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0017_phase09_payments_billing"
down_revision: str | None = "0016_phase08_ordering"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TENANT_TABLES = (
    "payment_intents",
    "payment_attempts",
    "payment_transactions",
    "cash_collections",
    "refunds",
    "tax_rules",
    "invoices",
    "ledger_accounts",
    "ledger_transactions",
    "ledger_entries",
    "reconciliation_runs",
    "reconciliation_items",
    "subscriptions",
    "subscription_invoices",
    "payment_idempotency_records",
)


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")
    ts_now = sa.text("CURRENT_TIMESTAMP")

    op.create_table(
        "payment_intents",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("customer_id", uuid_type, nullable=True),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("method_category", sa.String(30), nullable=False, server_default="UPI"),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("captured_amount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("status", sa.String(30), nullable=False, server_default="created"),
        sa.Column("provider_order_id", sa.String(120), nullable=True),
        sa.Column("checkout_url", sa.String(500), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_payment_intents_branch_tenant",
            ondelete="RESTRICT",
        ),
    )
    op.create_index("ix_payment_intents_order", "payment_intents", ["order_id"])
    op.create_index("ix_payment_intents_branch_status", "payment_intents", ["branch_id", "status"])

    op.create_table(
        "payment_attempts",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "payment_intent_id",
            uuid_type,
            sa.ForeignKey("payment_intents.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("method_category", sa.String(30), nullable=False),
        sa.Column("provider_payment_id", sa.String(120), nullable=True),
        sa.Column("status", sa.String(30), nullable=False, server_default="pending"),
        sa.Column("failure_reason", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )
    op.create_index("ix_payment_attempts_intent", "payment_attempts", ["payment_intent_id"])

    op.create_table(
        "payment_transactions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "payment_intent_id",
            uuid_type,
            sa.ForeignKey("payment_intents.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("provider_transaction_id", sa.String(120), nullable=False),
        sa.Column("transaction_type", sa.String(30), nullable=False, server_default="CAPTURE"),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("status", sa.String(30), nullable=False, server_default="succeeded"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint(
            "provider", "provider_transaction_id", name="uq_payment_tx_provider_ref"
        ),
    )

    op.create_table(
        "payment_events",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=True),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("provider_event_id", sa.String(150), nullable=False),
        sa.Column("event_type", sa.String(80), nullable=False),
        sa.Column("payload_json", json_type, nullable=False, server_default="{}"),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("quarantined", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("quarantine_reason", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("provider", "provider_event_id", name="uq_payment_events_provider_id"),
    )

    op.create_table(
        "cash_collections",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column(
            "payment_intent_id",
            uuid_type,
            sa.ForeignKey("payment_intents.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("cashier_user_id", uuid_type, nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("collection_reference", sa.String(60), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="CONFIRMED"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "collected_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now
        ),
        sa.UniqueConstraint("collection_reference", name="uq_cash_collection_ref"),
    )

    op.create_table(
        "refunds",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "payment_intent_id",
            uuid_type,
            sa.ForeignKey("payment_intents.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("reason", sa.String(255), nullable=False),
        sa.Column("reason_code", sa.String(50), nullable=False, server_default="CUSTOMER_REQUEST"),
        sa.Column("status", sa.String(30), nullable=False, server_default="requested"),
        sa.Column("requested_by", uuid_type, nullable=False),
        sa.Column("approved_by", uuid_type, nullable=True),
        sa.Column("provider_refund_id", sa.String(120), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "tax_rules",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=True),
        sa.Column("jurisdiction_code", sa.String(20), nullable=False, server_default="IN-GST"),
        sa.Column("tax_name", sa.String(100), nullable=False),
        sa.Column("tax_code", sa.String(40), nullable=False),
        sa.Column("rate_basis_points", sa.Integer(), nullable=False),
        sa.Column("inclusive", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "invoices",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "order_id", uuid_type, sa.ForeignKey("orders.id", ondelete="RESTRICT"), nullable=False
        ),
        sa.Column("invoice_number", sa.String(64), nullable=False),
        sa.Column("invoice_type", sa.String(30), nullable=False, server_default="ORDER_INVOICE"),
        sa.Column("issuer_name_snapshot", sa.String(200), nullable=False),
        sa.Column("customer_name_snapshot", sa.String(200), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("subtotal_minor", sa.BigInteger(), nullable=False),
        sa.Column("discount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("tax_total_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("grand_total_minor", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="ISSUED"),
        sa.Column("snapshot_json", json_type, nullable=False, server_default="{}"),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("organization_id", "invoice_number", name="uq_invoices_org_number"),
    )

    op.create_table(
        "ledger_accounts",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("account_code", sa.String(40), nullable=False),
        sa.Column("account_name", sa.String(120), nullable=False),
        sa.Column("account_type", sa.String(30), nullable=False),
        sa.UniqueConstraint("organization_id", "account_code", name="uq_ledger_acct_org_code"),
    )

    op.create_table(
        "ledger_transactions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("source_type", sa.String(40), nullable=False),
        sa.Column("source_id", uuid_type, nullable=False),
        sa.Column("transaction_reference", sa.String(80), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("description", sa.String(255), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="POSTED"),
        sa.Column("posted_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("transaction_reference", name="uq_ledger_tx_reference"),
    )

    op.create_table(
        "ledger_entries",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "ledger_transaction_id",
            uuid_type,
            sa.ForeignKey("ledger_transactions.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("account_code", sa.String(40), nullable=False),
        sa.Column("debit_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("credit_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("description", sa.String(255), nullable=True),
    )

    op.create_table(
        "reconciliation_runs",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("provider", sa.String(40), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="COMPLETED"),
        sa.Column("records_processed", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("matched_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("exception_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )

    op.create_table(
        "reconciliation_items",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "run_id",
            uuid_type,
            sa.ForeignKey("reconciliation_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("internal_transaction_id", uuid_type, nullable=True),
        sa.Column("provider_transaction_id", sa.String(120), nullable=True),
        sa.Column("internal_amount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("provider_amount_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("match_status", sa.String(40), nullable=False),
        sa.Column("difference_minor", sa.BigInteger(), nullable=False, server_default="0"),
    )

    op.create_table(
        "subscription_plans",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("plan_code", sa.String(40), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("billing_interval", sa.String(20), nullable=False, server_default="MONTHLY"),
        sa.Column("price_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("trial_days", sa.Integer(), nullable=False, server_default="14"),
        sa.Column("entitlements_json", json_type, nullable=False, server_default="{}"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("plan_code", name="uq_subscription_plans_code"),
    )

    op.create_table(
        "subscriptions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "plan_id",
            uuid_type,
            sa.ForeignKey("subscription_plans.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("status", sa.String(30), nullable=False, server_default="ACTIVE"),
        sa.Column("current_period_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("current_period_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "cancel_at_period_end", sa.Boolean(), nullable=False, server_default=sa.text("false")
        ),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
    )

    op.create_table(
        "subscription_invoices",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column(
            "subscription_id",
            uuid_type,
            sa.ForeignKey("subscriptions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("invoice_number", sa.String(64), nullable=False),
        sa.Column("amount_minor", sa.BigInteger(), nullable=False),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("status", sa.String(30), nullable=False, server_default="PAID"),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.UniqueConstraint("invoice_number", name="uq_sub_invoices_number"),
    )

    op.create_table(
        "payment_idempotency_records",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("scope", sa.String(80), nullable=False),
        sa.Column("idempotency_key_hash", sa.String(128), nullable=False),
        sa.Column("request_fingerprint", sa.String(128), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="COMPLETED"),
        sa.Column("response_snapshot", json_type, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=ts_now),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint(
            "scope", "idempotency_key_hash", name="uq_payment_idempotency_scope_key"
        ),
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
    op.drop_table("subscription_plans")
    op.drop_table("payment_events")
