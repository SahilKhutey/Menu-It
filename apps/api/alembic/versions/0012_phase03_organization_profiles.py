"""Create Phase 03 organization_profiles table with tenant RLS."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012_phase03_org_profiles"
down_revision: str | None = "0011_phase02_rbac_profiles"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    uuid_type = sa.Uuid(as_uuid=True)

    op.create_table(
        "organization_profiles",
        sa.Column("id", uuid_type, primary_key=True, nullable=False),
        sa.Column(
            "organization_id",
            uuid_type,
            sa.ForeignKey("organizations.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("legal_name", sa.String(250), nullable=True),
        sa.Column("business_type", sa.String(80), nullable=True),
        sa.Column("registration_number", sa.String(100), nullable=True),
        sa.Column("tax_identifier", sa.String(100), nullable=True),
        sa.Column("contact_email", sa.String(320), nullable=True),
        sa.Column("contact_phone", sa.String(30), nullable=True),
        sa.Column("website", sa.String(500), nullable=True),
        sa.Column("address_line_1", sa.String(250), nullable=True),
        sa.Column("address_line_2", sa.String(250), nullable=True),
        sa.Column("city", sa.String(120), nullable=True),
        sa.Column("state_region", sa.String(120), nullable=True),
        sa.Column("postal_code", sa.String(30), nullable=True),
        sa.Column("country_code", sa.String(2), nullable=False, server_default="IN"),
        sa.Column(
            "verification_status",
            sa.String(32),
            nullable=False,
            server_default="unverified",
        ),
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
    )
    op.create_index(
        "ix_organization_profiles_organization_id",
        "organization_profiles",
        ["organization_id"],
        unique=True,
    )

    bind = op.get_bind()
    if bind.dialect.name == "postgresql":
        op.execute("ALTER TABLE organization_profiles ENABLE ROW LEVEL SECURITY;")
        op.execute("ALTER TABLE organization_profiles FORCE ROW LEVEL SECURITY;")
        op.execute(
            """
            CREATE POLICY tenant_isolation_organization_profiles ON organization_profiles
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
    if bind.dialect.name == "postgresql":
        op.execute(
            "DROP POLICY IF EXISTS tenant_isolation_organization_profiles ON organization_profiles;"
        )
        op.execute("ALTER TABLE organization_profiles DISABLE ROW LEVEL SECURITY;")
    op.drop_table("organization_profiles")
