"""Create Phase 07 table and dining operations tables with composite tenant FKs and RLS."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0015_phase07_table_operations"
down_revision: str | None = "0014_phase06_publishing"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TENANT_TABLES = (
    "restaurant_floors",
    "restaurant_sections",
    "dining_tables",
    "table_status_history",
    "reservations",
    "reservation_table_assignments",
    "dining_sessions",
    "dining_session_tables",
    "table_transfers",
    "table_staff_assignments",
    "table_qr_assignments",
)


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")

    op.create_table(
        "restaurant_floors",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("floor_number", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("layout_width", sa.Numeric(10, 2), nullable=False, server_default="1000"),
        sa.Column("layout_height", sa.Numeric(10, 2), nullable=False, server_default="700"),
        sa.Column("background_image_url", sa.String(500), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.UniqueConstraint("branch_id", "floor_number", name="uq_restaurant_floors_branch_num"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_floors_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_restaurant_floors_branch", "restaurant_floors", ["branch_id", "is_active"])

    op.create_table(
        "restaurant_sections",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "floor_id",
            uuid_type,
            sa.ForeignKey("restaurant_floors.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("color", sa.String(20), nullable=True),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.UniqueConstraint("floor_id", "name", name="uq_restaurant_sections_floor_name"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_sections_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index(
        "ix_restaurant_sections_floor", "restaurant_sections", ["floor_id", "sort_order"]
    )

    op.create_table(
        "dining_tables",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "floor_id",
            uuid_type,
            sa.ForeignKey("restaurant_floors.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "section_id",
            uuid_type,
            sa.ForeignKey("restaurant_sections.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("table_code", sa.String(40), nullable=False),
        sa.Column("display_name", sa.String(100), nullable=False),
        sa.Column("table_type", sa.String(30), nullable=False, server_default="STANDARD"),
        sa.Column("capacity_min", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("capacity_max", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("shape", sa.String(20), nullable=False, server_default="RECTANGLE"),
        sa.Column("position_x", sa.Numeric(10, 2), nullable=False, server_default="0"),
        sa.Column("position_y", sa.Numeric(10, 2), nullable=False, server_default="0"),
        sa.Column("width", sa.Numeric(10, 2), nullable=False, server_default="100"),
        sa.Column("height", sa.Numeric(10, 2), nullable=False, server_default="70"),
        sa.Column("rotation", sa.Numeric(6, 2), nullable=False, server_default="0"),
        sa.Column("operational_status", sa.String(30), nullable=False, server_default="AVAILABLE"),
        sa.Column("held_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.UniqueConstraint("branch_id", "table_code", name="uq_dining_tables_branch_code"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_dining_tables_branch_tenant",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint("capacity_min >= 1", name="ck_dining_tables_cap_min"),
        sa.CheckConstraint("capacity_max >= capacity_min", name="ck_dining_tables_cap_max"),
        sa.CheckConstraint("width > 0 AND height > 0", name="ck_dining_tables_dims"),
    )
    op.create_index(
        "ix_dining_tables_branch_floor", "dining_tables", ["branch_id", "floor_id", "is_active"]
    )
    op.create_index(
        "ix_dining_tables_branch_status", "dining_tables", ["branch_id", "operational_status"]
    )

    op.create_table(
        "table_status_history",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "table_id",
            uuid_type,
            sa.ForeignKey("dining_tables.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("previous_status", sa.String(30), nullable=True),
        sa.Column("new_status", sa.String(30), nullable=False),
        sa.Column("reason", sa.String(255), nullable=True),
        sa.Column("related_session_id", uuid_type, nullable=True),
        sa.Column("related_reservation_id", uuid_type, nullable=True),
        sa.Column("changed_by", uuid_type, nullable=True),
        sa.Column(
            "changed_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_status_history_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index(
        "ix_table_status_history_table_time", "table_status_history", ["table_id", "changed_at"]
    )

    op.create_table(
        "reservations",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("reservation_reference", sa.String(40), nullable=False),
        sa.Column("guest_name", sa.String(150), nullable=False),
        sa.Column("guest_phone", sa.String(30), nullable=True),
        sa.Column("guest_email", sa.String(255), nullable=True),
        sa.Column("party_size", sa.Integer(), nullable=False),
        sa.Column("reservation_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("estimated_duration_minutes", sa.Integer(), nullable=False, server_default="90"),
        sa.Column("status", sa.String(30), nullable=False, server_default="PENDING"),
        sa.Column("guest_notes", sa.Text(), nullable=True),
        sa.Column("internal_notes", sa.Text(), nullable=True),
        sa.Column("source", sa.String(30), nullable=False, server_default="STAFF"),
        sa.Column("checked_in_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("seated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", uuid_type, nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.UniqueConstraint(
            "branch_id", "reservation_reference", name="uq_reservations_branch_ref"
        ),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_reservations_branch_tenant",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint("party_size > 0", name="ck_reservations_party_size"),
        sa.CheckConstraint("estimated_duration_minutes > 0", name="ck_reservations_duration"),
    )
    op.create_index(
        "ix_reservations_branch_datetime", "reservations", ["branch_id", "reservation_at"]
    )
    op.create_index(
        "ix_reservations_branch_status_datetime",
        "reservations",
        ["branch_id", "status", "reservation_at"],
    )

    op.create_table(
        "reservation_table_assignments",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "reservation_id",
            uuid_type,
            sa.ForeignKey("reservations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "table_id",
            uuid_type,
            sa.ForeignKey("dining_tables.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column("assigned_by", uuid_type, nullable=True),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("assignment_status", sa.String(20), nullable=False, server_default="ACTIVE"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_res_table_assign_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index(
        "ix_reservation_assignment_reservation", "reservation_table_assignments", ["reservation_id"]
    )
    op.create_index(
        "ix_reservation_assignment_table",
        "reservation_table_assignments",
        ["table_id", "assignment_status"],
    )

    op.create_table(
        "dining_sessions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column("session_reference", sa.String(40), nullable=False),
        sa.Column(
            "reservation_id",
            uuid_type,
            sa.ForeignKey("reservations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("party_size", sa.Integer(), nullable=False),
        sa.Column("guest_name", sa.String(150), nullable=True),
        sa.Column("session_status", sa.String(20), nullable=False, server_default="OPEN"),
        sa.Column(
            "opened_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column("seated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("billing_started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("opened_by", uuid_type, nullable=True),
        sa.Column("closed_by", uuid_type, nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.UniqueConstraint("branch_id", "session_reference", name="uq_dining_sessions_branch_ref"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_dining_sessions_branch_tenant",
            ondelete="CASCADE",
        ),
        sa.CheckConstraint("party_size > 0", name="ck_dining_sessions_party_size"),
    )
    op.create_index(
        "ix_dining_sessions_branch_status", "dining_sessions", ["branch_id", "session_status"]
    )
    op.create_index(
        "ix_dining_sessions_branch_opened", "dining_sessions", ["branch_id", "opened_at"]
    )

    op.create_table(
        "dining_session_tables",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "session_id",
            uuid_type,
            sa.ForeignKey("dining_sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "table_id",
            uuid_type,
            sa.ForeignKey("dining_tables.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("assignment_reason", sa.String(100), nullable=True),
        sa.Column("is_primary", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_session_tables_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_session_tables_session", "dining_session_tables", ["session_id"])

    op.create_table(
        "table_transfers",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "session_id",
            uuid_type,
            sa.ForeignKey("dining_sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("source_table_ids", json_type, nullable=False, server_default="[]"),
        sa.Column("destination_table_ids", json_type, nullable=False, server_default="[]"),
        sa.Column("reason", sa.String(255), nullable=True),
        sa.Column("transferred_by", uuid_type, nullable=False),
        sa.Column(
            "transferred_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_transfers_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_table_transfers_session", "table_transfers", ["session_id"])

    op.create_table(
        "table_staff_assignments",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "table_id",
            uuid_type,
            sa.ForeignKey("dining_tables.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "staff_user_id",
            uuid_type,
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "session_id",
            uuid_type,
            sa.ForeignKey("dining_sessions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("assignment_role", sa.String(30), nullable=False, server_default="SERVER"),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("assigned_by", uuid_type, nullable=True),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_staff_assign_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index(
        "ix_table_staff_branch_table", "table_staff_assignments", ["branch_id", "table_id"]
    )

    op.create_table(
        "table_qr_assignments",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("branch_id", uuid_type, nullable=False),
        sa.Column(
            "table_id",
            uuid_type,
            sa.ForeignKey("dining_tables.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "qr_code_id",
            uuid_type,
            sa.ForeignKey("restaurant_qr_codes.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("public_table_token", sa.String(64), nullable=False),
        sa.Column(
            "assigned_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("CURRENT_TIMESTAMP"),
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("assigned_by", uuid_type, nullable=True),
        sa.UniqueConstraint("public_table_token", name="uq_table_qr_public_token"),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "branch_id"],
            ["branches.organization_id", "branches.restaurant_id", "branches.id"],
            name="fk_table_qr_assign_branch_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_table_qr_public_token", "table_qr_assignments", ["public_table_token"])
    op.create_index("ix_table_qr_table", "table_qr_assignments", ["table_id", "revoked_at"])

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute(
            "CREATE UNIQUE INDEX uq_session_tables_active_table "
            "ON dining_session_tables (table_id) WHERE released_at IS NULL;"
        )
        op.execute(
            "CREATE UNIQUE INDEX uq_active_qr_per_table "
            "ON table_qr_assignments (table_id) WHERE revoked_at IS NULL;"
        )
        op.execute(
            "CREATE UNIQUE INDEX uq_active_table_per_qr "
            "ON table_qr_assignments (qr_code_id) WHERE revoked_at IS NULL;"
        )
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
