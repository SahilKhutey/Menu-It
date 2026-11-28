# P03-00 — Security & Tenant Isolation Baseline

## Verified Existing Controls
1. **Composite Tenant Foreign Keys (`0009_fcd14_org_branch`)**:
   - `branches` enforces `fk_branch_restaurant_tenant (organization_id, restaurant_id) -> restaurants (organization_id, id)`.
   - `branch_assignments` enforces `fk_branch_assignment_tenant_branch (organization_id, restaurant_id, branch_id) -> branches (organization_id, restaurant_id, id)`.
   - `restaurant_settings` enforces `fk_restaurant_settings_org_restaurant (organization_id, restaurant_id) -> restaurants (organization_id, id)`.
2. **PostgreSQL Row-Level Security (`0009_fcd14_org_branch`, `0010_fcd15_config`)**:
   - `ENABLE ROW LEVEL SECURITY` and `FORCE ROW LEVEL SECURITY` are enabled on tenant-scoped tables with `tenant_isolation_<table>` policies checking `app.organization_id`.
3. **Immutable `TenantContext` (`tenancy/context.py`)**:
   - Server-resolved `organization_id`, `user_id`, `organization_role`, `restaurant_id`, `restaurant_role`, `correlation_id`.

## Security Hardening Targets for Phase 03
1. **Branch-Scoped Authorization (`P03-07`)**: Replace static `ORGANIZATION_ROLE_PERMISSIONS` checks in `branches.py` with `PermissionService` + `BranchAssignment` verification so a branch manager for Branch A cannot mutate Branch B.
2. **Suspended Organization Enforcement (`P03-10`)**: Block write operations (restaurant/branch creation, staff invitations) when `Organization.status != ACTIVE`.
3. **Entitlement Checks (`P03-11`)**: Enforce `EntitlementService.check(...)` before creating organizations, restaurants, branches, or invitations.
4. **Validated Organization Switching (`P03-09`)**: Validate active membership & active organization status on every `/me/active-organization` switch.
