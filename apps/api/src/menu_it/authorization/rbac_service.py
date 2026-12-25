"""Configurable RBAC and fine-grained PermissionService (P02-06, P02-07)."""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authorization.evaluator import (
    has_organization_permission,
    has_platform_permission,
    has_restaurant_permission,
)
from menu_it.authorization.permissions import Permission
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
)
from menu_it.database.models.platform import (
    PlatformMembership,
    PlatformMembershipStatus,
)
from menu_it.database.models.rbac import (
    PermissionRecord,
    Role,
    RolePermission,
    RoleScope,
    UserRoleAssignment,
)
from menu_it.database.models.restaurant_membership import RestaurantMembership
from menu_it.database.models.user import User, UserStatus


class RBACError(Exception):
    """Base error for RBAC management operations."""


class SystemRoleProtectedError(RBACError):
    """Raised when attempting to modify or delete a protected system role."""


class RoleNotFoundError(RBACError):
    """Raised when a role or assignment cannot be found in scope."""


class InvalidScopeError(RBACError):
    """Raised when role assignment scope fields are inconsistent."""


@dataclass(frozen=True)
class AccessRequest:
    """Fine-grained authorization evaluation request."""

    user_id: UUID
    permission: str
    organization_id: UUID | None = None
    restaurant_id: UUID | None = None
    branch_id: UUID | None = None


class RBACService:
    """Manages configurable roles, permission assignments, and user role bindings."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def ensure_catalog_seeded(self) -> list[PermissionRecord]:
        """Ensure canonical Permission enum tokens exist in the permissions table."""
        existing_res = await self.session.execute(select(PermissionRecord))
        existing = {p.name: p for p in existing_res.scalars().all()}

        created: list[PermissionRecord] = []
        for perm in Permission:
            if perm.value not in existing:
                resource, action = perm.value.split(":", 1)
                record = PermissionRecord(
                    name=perm.value,
                    resource=resource,
                    action=action,
                    description=f"Permission to {action.replace('_', ' ')} {resource}",
                )
                self.session.add(record)
                existing[perm.value] = record
                created.append(record)

        if created:
            await self.session.flush()
        return list(existing.values())

    async def list_roles(self, organization_id: UUID) -> list[Role]:
        """List system roles and custom roles belonging to the organization."""
        stmt = select(Role).where(
            (Role.organization_id == organization_id) | (Role.organization_id.is_(None))
        )
        res = await self.session.execute(stmt)
        return list(res.scalars().all())

    async def get_role(self, role_id: UUID, organization_id: UUID) -> Role:
        """Fetch a role scoped to the organization or global system roles."""
        role = await self.session.get(Role, role_id)
        if not role or (
            role.organization_id is not None and role.organization_id != organization_id
        ):
            raise RoleNotFoundError("Role not found.")
        return role

    async def create_role(
        self,
        *,
        organization_id: UUID,
        name: str,
        slug: str,
        scope_type: RoleScope,
        description: str | None = None,
    ) -> Role:
        """Create a custom organization-scoped role."""
        if scope_type == RoleScope.PLATFORM:
            raise InvalidScopeError(
                "Platform-scoped roles cannot be created inside an organization."
            )

        role = Role(
            name=name.strip(),
            slug=slug.strip().lower(),
            description=description.strip() if description else None,
            scope_type=scope_type,
            is_system=False,
            organization_id=organization_id,
        )
        self.session.add(role)
        await self.session.flush()
        return role

    async def update_role(
        self,
        *,
        role_id: UUID,
        organization_id: UUID,
        name: str | None = None,
        description: str | None = None,
    ) -> Role:
        """Update a non-system role's metadata."""
        role = await self.get_role(role_id, organization_id)
        if role.is_system:
            raise SystemRoleProtectedError("System roles cannot be modified.")
        if name is not None:
            role.name = name.strip()
        if description is not None:
            role.description = description.strip() or None
        await self.session.flush()
        return role

    async def delete_role(self, *, role_id: UUID, organization_id: UUID) -> None:
        """Delete a custom role."""
        role = await self.get_role(role_id, organization_id)
        if role.is_system:
            raise SystemRoleProtectedError("System roles cannot be deleted.")
        await self.session.delete(role)
        await self.session.flush()

    async def get_role_permissions(self, *, role_id: UUID, organization_id: UUID) -> list[str]:
        """List permission names assigned to a role."""
        await self.get_role(role_id, organization_id)
        stmt = (
            select(PermissionRecord.name)
            .join(RolePermission, RolePermission.permission_id == PermissionRecord.id)
            .where(RolePermission.role_id == role_id)
        )
        res = await self.session.execute(stmt)
        return list(res.scalars().all())

    async def set_role_permissions(
        self,
        *,
        role_id: UUID,
        organization_id: UUID,
        permission_names: list[str],
    ) -> list[str]:
        """Replace the permission set for a custom role."""
        role = await self.get_role(role_id, organization_id)
        if role.is_system:
            raise SystemRoleProtectedError("System role permissions cannot be modified.")

        catalog = {p.name: p for p in await self.ensure_catalog_seeded()}
        unknown = [name for name in permission_names if name not in catalog]
        if unknown:
            raise InvalidScopeError(f"Unknown permissions: {', '.join(unknown)}")

        await self.session.execute(delete(RolePermission).where(RolePermission.role_id == role_id))
        for name in dict.fromkeys(permission_names):
            self.session.add(RolePermission(role_id=role_id, permission_id=catalog[name].id))
        await self.session.flush()
        return list(dict.fromkeys(permission_names))

    async def assign_user_role(
        self,
        *,
        user_id: UUID,
        role_id: UUID,
        organization_id: UUID,
        restaurant_id: UUID | None = None,
        branch_id: UUID | None = None,
    ) -> UserRoleAssignment:
        """Bind a role to a user within an explicit scope."""
        role = await self.get_role(role_id, organization_id)
        if role.scope_type == RoleScope.RESTAURANT and restaurant_id is None:
            raise InvalidScopeError("Restaurant-scoped role requires restaurant_id.")
        if role.scope_type == RoleScope.BRANCH and branch_id is None:
            raise InvalidScopeError("Branch-scoped role requires branch_id.")

        assignment = UserRoleAssignment(
            user_id=user_id,
            role_id=role.id,
            scope_type=role.scope_type,
            organization_id=organization_id,
            restaurant_id=restaurant_id,
            branch_id=branch_id,
        )
        self.session.add(assignment)
        await self.session.flush()
        return assignment

    async def remove_user_role(
        self,
        *,
        user_id: UUID,
        assignment_id: UUID,
        organization_id: UUID,
    ) -> None:
        """Remove a user role assignment within the organization."""
        assignment = await self.session.get(UserRoleAssignment, assignment_id)
        if (
            not assignment
            or assignment.user_id != user_id
            or assignment.organization_id != organization_id
        ):
            raise RoleNotFoundError("Role assignment not found.")
        await self.session.delete(assignment)
        await self.session.flush()


class PermissionService:
    """Evaluates fine-grained permissions combining FCD policies and custom DB RBAC."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def has_permission(self, request: AccessRequest) -> bool:
        """Evaluate access request with deny-by-default semantics."""
        user = await self.session.get(User, request.user_id)
        if not user or user.status != UserStatus.ACTIVE:
            return False

        try:
            perm_enum = Permission(request.permission)
        except ValueError:
            perm_enum = None

        # 1. Platform-level check
        plat_res = await self.session.execute(
            select(PlatformMembership).where(
                PlatformMembership.user_id == request.user_id,
                PlatformMembership.status == PlatformMembershipStatus.ACTIVE,
            )
        )
        plat = plat_res.scalar_one_or_none()
        if plat and perm_enum and has_platform_permission(plat.role, perm_enum):
            return True

        if request.organization_id is None:
            return False

        # 2. Organization membership required for any tenant-scoped access
        org_res = await self.session.execute(
            select(OrganizationMembership).where(
                OrganizationMembership.user_id == request.user_id,
                OrganizationMembership.organization_id == request.organization_id,
                OrganizationMembership.status == MembershipStatus.ACTIVE,
            )
        )
        org_member = org_res.scalar_one_or_none()
        if not org_member:
            return False

        if perm_enum and has_organization_permission(org_member.role, perm_enum):
            return True

        # 3. Restaurant-level assignment fallback
        if request.restaurant_id and perm_enum:
            rest_res = await self.session.execute(
                select(RestaurantMembership).where(
                    RestaurantMembership.user_id == request.user_id,
                    RestaurantMembership.restaurant_id == request.restaurant_id,
                )
            )
            rest_member = rest_res.scalar_one_or_none()
            if rest_member and has_restaurant_permission(rest_member.role, perm_enum):
                return True

        # 4. Custom DB-backed role assignments
        custom_stmt = (
            select(UserRoleAssignment)
            .join(Role, Role.id == UserRoleAssignment.role_id)
            .join(RolePermission, RolePermission.role_id == Role.id)
            .join(PermissionRecord, PermissionRecord.id == RolePermission.permission_id)
            .where(
                UserRoleAssignment.user_id == request.user_id,
                UserRoleAssignment.organization_id == request.organization_id,
                PermissionRecord.name == request.permission,
            )
        )
        custom_res = await self.session.execute(custom_stmt)
        for assignment in custom_res.scalars().all():
            if assignment.scope_type == RoleScope.ORGANIZATION:
                return True
            if (
                assignment.scope_type == RoleScope.RESTAURANT
                and assignment.restaurant_id == request.restaurant_id
            ):
                return True
            if (
                assignment.scope_type == RoleScope.BRANCH
                and assignment.branch_id == request.branch_id
            ):
                return True

        return False
