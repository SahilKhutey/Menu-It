"""Configurable RBAC database models (P02-06, P02-07)."""

import enum
import uuid

from sqlalchemy import (
    Boolean,
    Enum,
    ForeignKey,
    Index,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from menu_it.database.base import Base
from menu_it.database.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class RoleScope(str, enum.Enum):
    """Authorization scope for a configurable role or assignment."""

    PLATFORM = "platform"
    ORGANIZATION = "organization"
    RESTAURANT = "restaurant"
    BRANCH = "branch"
    CUSTOMER = "customer"


class Role(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Configurable role definition scoped to platform or organization."""

    __tablename__ = "roles"
    __table_args__ = (
        UniqueConstraint("slug", "organization_id", name="uq_roles_slug_org"),
        Index("ix_roles_scope_type", "scope_type"),
    )

    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    scope_type: Mapped[RoleScope] = mapped_column(
        Enum(RoleScope, name="role_scope", native_enum=False),
        nullable=False,
    )
    is_system: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    role_permissions: Mapped[list["RolePermission"]] = relationship(
        "RolePermission",
        back_populates="role",
        cascade="all, delete-orphan",
    )


class PermissionRecord(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Cataloged fine-grained permission token (resource:action)."""

    __tablename__ = "permissions"
    __table_args__ = (UniqueConstraint("name", name="uq_permissions_name"),)

    name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    resource: Mapped[str] = mapped_column(String(60), nullable=False)
    action: Mapped[str] = mapped_column(String(60), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)


class RolePermission(UUIDPrimaryKeyMixin, Base):
    """Join table assigning permissions to roles."""

    __tablename__ = "role_permissions"
    __table_args__ = (
        UniqueConstraint("role_id", "permission_id", name="uq_role_permissions_pair"),
    )

    role_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    permission_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("permissions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    role: Mapped["Role"] = relationship("Role", back_populates="role_permissions")
    permission: Mapped["PermissionRecord"] = relationship("PermissionRecord")


class UserRoleAssignment(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Scoped assignment of a role to a user."""

    __tablename__ = "user_roles"
    __table_args__ = (
        Index("ix_user_roles_user_scope", "user_id", "scope_type"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    role_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("roles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    scope_type: Mapped[RoleScope] = mapped_column(
        Enum(RoleScope, name="user_role_scope", native_enum=False),
        nullable=False,
    )
    organization_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    restaurant_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("restaurants.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    branch_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("branches.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )

    role: Mapped["Role"] = relationship("Role")
