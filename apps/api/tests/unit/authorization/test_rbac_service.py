"""Unit tests for configurable RBACService and PermissionService (P02-06, P02-07)."""

import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from menu_it.authorization.permissions import Permission
from menu_it.authorization.rbac_service import (
    AccessRequest,
    InvalidScopeError,
    PermissionService,
    RBACService,
    SystemRoleProtectedError,
)
from menu_it.database.models.organization import (
    Organization,
    OrganizationStatus,
    Tenant,
    TenantStatus,
)
from menu_it.database.models.organization_membership import (
    MembershipStatus,
    OrganizationMembership,
    OrganizationRole,
)
from menu_it.database.models.rbac import Role, RoleScope
from menu_it.database.models.user import User, UserStatus


async def test_rbac_custom_role_and_permission_evaluation(db_session: AsyncSession) -> None:
    tenant = Tenant(
        id=uuid.uuid4(), name="Test Tenant", slug="test-tenant", status=TenantStatus.ACTIVE
    )
    org_a = Organization(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        name="Org A",
        slug="org-a",
        country_code="US",
        currency_code="USD",
        timezone="UTC",
        status=OrganizationStatus.ACTIVE,
    )
    org_b = Organization(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        name="Org B",
        slug="org-b",
        country_code="US",
        currency_code="USD",
        timezone="UTC",
        status=OrganizationStatus.ACTIVE,
    )
    user = User(
        id=uuid.uuid4(),
        email="cashier@example.com",
        normalized_email="cashier@example.com",
        display_name="Cashier One",
        email_verified=True,
        status=UserStatus.ACTIVE,
    )
    db_session.add_all([tenant, org_a, org_b, user])
    await db_session.flush()

    db_session.add(
        OrganizationMembership(
            organization_id=org_a.id,
            user_id=user.id,
            role=OrganizationRole.VIEWER,
            status=MembershipStatus.ACTIVE,
        )
    )
    await db_session.flush()

    rbac = RBACService(db_session)
    perm_svc = PermissionService(db_session)

    # Custom role granting menu:publish inside Org A
    custom_role = await rbac.create_role(
        organization_id=org_a.id,
        name="Menu Publisher",
        slug="menu-publisher",
        scope_type=RoleScope.ORGANIZATION,
    )
    await rbac.set_role_permissions(
        role_id=custom_role.id,
        organization_id=org_a.id,
        permission_names=[Permission.MENU_PUBLISH.value],
    )
    await rbac.assign_user_role(
        user_id=user.id,
        role_id=custom_role.id,
        organization_id=org_a.id,
    )
    await db_session.commit()

    # Allowed in Org A via custom role
    assert (
        await perm_svc.has_permission(
            AccessRequest(
                user_id=user.id,
                permission=Permission.MENU_PUBLISH.value,
                organization_id=org_a.id,
            )
        )
        is True
    )

    # Denied for ungranted permission in Org A
    assert (
        await perm_svc.has_permission(
            AccessRequest(
                user_id=user.id,
                permission=Permission.ORGANIZATION_SUSPEND.value,
                organization_id=org_a.id,
            )
        )
        is False
    )

    # Cross-organization access denied
    assert (
        await perm_svc.has_permission(
            AccessRequest(
                user_id=user.id,
                permission=Permission.MENU_PUBLISH.value,
                organization_id=org_b.id,
            )
        )
        is False
    )


async def test_system_role_cannot_be_modified_or_deleted(db_session: AsyncSession) -> None:
    sys_role = Role(
        id=uuid.uuid4(),
        name="System Admin",
        slug="system-admin",
        scope_type=RoleScope.ORGANIZATION,
        is_system=True,
        organization_id=None,
    )
    db_session.add(sys_role)
    await db_session.commit()

    rbac = RBACService(db_session)
    org_id = uuid.uuid4()

    with pytest.raises(SystemRoleProtectedError):
        await rbac.update_role(role_id=sys_role.id, organization_id=org_id, name="Tampered")

    with pytest.raises(SystemRoleProtectedError):
        await rbac.delete_role(role_id=sys_role.id, organization_id=org_id)

    with pytest.raises(InvalidScopeError):
        await rbac.create_role(
            organization_id=org_id,
            name="Bad Platform Role",
            slug="bad-platform",
            scope_type=RoleScope.PLATFORM,
        )
