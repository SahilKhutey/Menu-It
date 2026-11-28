"""Create Phase 05 menu management tables with composite tenant FKs and RLS."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0013_phase05_menus"
down_revision: str | None = "0012_phase03_org_profiles"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TENANT_TABLES = (
    "menus",
    "menu_categories",
    "menu_products",
    "menu_product_media",
    "product_variant_groups",
    "product_variant_options",
    "product_addon_groups",
    "product_addon_options",
    "menu_schedule_periods",
    "menu_schedule_exceptions",
    "menu_versions",
    "menu_import_jobs",
)


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)
    json_type = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")

    op.create_table(
        "menus",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("slug", sa.String(180), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("menu_type", sa.String(40), nullable=False, server_default="GENERAL"),
        sa.Column("status", sa.String(30), nullable=False, server_default="DRAFT"),
        sa.Column("is_default", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("timezone", sa.String(64), nullable=False, server_default="UTC"),
        sa.Column("published_version_id", uuid_type, nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id"],
            ["restaurants.organization_id", "restaurants.id"],
            name="fk_menus_restaurant_tenant",
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint("restaurant_id", "slug", name="uq_menus_restaurant_slug"),
        sa.UniqueConstraint("organization_id", "restaurant_id", "id", name="uq_menus_org_rest_id"),
    )
    op.create_index("ix_menus_restaurant_status", "menus", ["restaurant_id", "status"])

    op.create_table(
        "menu_categories",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("menu_id", uuid_type, nullable=False),
        sa.Column("parent_category_id", uuid_type, sa.ForeignKey("menu_categories.id", ondelete="SET NULL"), nullable=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("image_asset_id", uuid_type, nullable=True),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_visible", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("status", sa.String(30), nullable=False, server_default="ACTIVE"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.ForeignKeyConstraint(
            ["organization_id", "restaurant_id", "menu_id"],
            ["menus.organization_id", "menus.restaurant_id", "menus.id"],
            name="fk_menu_categories_menu_tenant",
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint("restaurant_id", "id", name="uq_menu_categories_rest_id"),
    )
    op.create_index("ix_menu_categories_menu_order", "menu_categories", ["menu_id", "display_order"])

    op.create_table(
        "menu_products",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("category_id", uuid_type, nullable=False),
        sa.Column("name", sa.String(180), nullable=False),
        sa.Column("slug", sa.String(200), nullable=False),
        sa.Column("short_description", sa.String(300), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("sku", sa.String(100), nullable=True),
        sa.Column("base_price_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("currency_code", sa.String(3), nullable=False, server_default="INR"),
        sa.Column("price_display_mode", sa.String(20), nullable=False, server_default="tax_exclusive"),
        sa.Column("tax_rate_bps", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_featured", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("status", sa.String(30), nullable=False, server_default="ACTIVE"),
        sa.Column("manual_availability", sa.String(30), nullable=False, server_default="AVAILABLE"),
        sa.Column("stock_mode", sa.String(30), nullable=False, server_default="UNTRACKED"),
        sa.Column("stock_quantity", sa.Integer(), nullable=True),
        sa.Column("dietary_attributes", json_type, nullable=False, server_default="[]"),
        sa.Column("allergens", json_type, nullable=False, server_default="[]"),
        sa.Column("ingredient_description", sa.Text(), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.ForeignKeyConstraint(
            ["restaurant_id", "category_id"],
            ["menu_categories.restaurant_id", "menu_categories.id"],
            name="fk_menu_products_category_tenant",
            ondelete="CASCADE",
        ),
    )
    op.create_index("ix_menu_products_category_order", "menu_products", ["category_id", "display_order"])
    op.create_index("ix_menu_products_restaurant_status", "menu_products", ["restaurant_id", "status"])

    op.create_table(
        "menu_product_media",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("product_id", uuid_type, sa.ForeignKey("menu_products.id", ondelete="CASCADE"), nullable=False),
        sa.Column("media_asset_id", uuid_type, nullable=False),
        sa.Column("media_role", sa.String(30), nullable=False, server_default="gallery"),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("alt_text", sa.String(250), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "product_variant_groups",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("product_id", uuid_type, sa.ForeignKey("menu_products.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("selection_type", sa.String(20), nullable=False, server_default="single"),
        sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("min_selections", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("max_selections", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "product_variant_options",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("variant_group_id", uuid_type, sa.ForeignKey("product_variant_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("sku", sa.String(100), nullable=True),
        sa.Column("price_adjustment_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("explicit_price_minor", sa.BigInteger(), nullable=True),
        sa.Column("is_available", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "product_addon_groups",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("product_id", uuid_type, sa.ForeignKey("menu_products.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("selection_type", sa.String(20), nullable=False, server_default="multiple"),
        sa.Column("is_required", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("min_selections", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("max_selections", sa.Integer(), nullable=False, server_default="4"),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "product_addon_options",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("addon_group_id", uuid_type, sa.ForeignKey("product_addon_groups.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("price_adjustment_minor", sa.BigInteger(), nullable=False, server_default="0"),
        sa.Column("is_available", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "menu_schedule_periods",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("menu_id", uuid_type, sa.ForeignKey("menus.id", ondelete="CASCADE"), nullable=False),
        sa.Column("day_of_week", sa.SmallInteger(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("end_time", sa.Time(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "menu_schedule_exceptions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("menu_id", uuid_type, sa.ForeignKey("menus.id", ondelete="CASCADE"), nullable=False),
        sa.Column("exception_date", sa.Date(), nullable=False),
        sa.Column("is_closed", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("start_time", sa.Time(), nullable=True),
        sa.Column("end_time", sa.Time(), nullable=True),
        sa.Column("reason", sa.String(250), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
    )

    op.create_table(
        "menu_versions",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("menu_id", uuid_type, sa.ForeignKey("menus.id", ondelete="CASCADE"), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(30), nullable=False, server_default="PUBLISHED"),
        sa.Column("snapshot_json", json_type, nullable=False, server_default="{}"),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.Column("published_by", uuid_type, nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.UniqueConstraint("menu_id", "version_number", name="uq_menu_versions_menu_number"),
    )
    op.create_index("ix_menu_versions_menu_number", "menu_versions", ["menu_id", "version_number"])

    op.create_table(
        "menu_import_jobs",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column("organization_id", uuid_type, nullable=False),
        sa.Column("restaurant_id", uuid_type, nullable=False),
        sa.Column("menu_id", uuid_type, sa.ForeignKey("menus.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(40), nullable=False, server_default="VALIDATION_COMPLETED"),
        sa.Column("total_rows", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("valid_rows_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("invalid_rows_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("parsed_payload", json_type, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("CURRENT_TIMESTAMP")),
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
