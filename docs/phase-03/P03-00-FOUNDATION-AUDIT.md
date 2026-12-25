# P03-00 — Phase 03 Foundation Audit & Readiness

**Phase:** Phase 03 — Organization & Restaurant Management  
**Branch:** `develop` (`3de3240`)  
**Audit Date:** 2026-11-28  

---

## 1. Executive Summary

The `Menu-it` backend already possesses a **production-grade FCD-14 & FCD-15 multi-tenant business foundation** (`organizations`, `restaurants`, `branches`, `organization_memberships`, `restaurant_memberships`, `branch_assignments`, `organization_settings`, `restaurant_settings`, `restaurant_profiles`, `restaurant_branding`, `restaurant_weekly_hours`, `restaurant_service_configurations`, `restaurant_operational_settings`, `branch_configurations`, and `restaurant_publications`), backed by composite tenant foreign keys, PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY`), outbox events (FCD-10), and security audit logging (FCD-11).

Phase 03 should **not** recreate any of these canonical entities or services. Instead, Phase 03 should **close the remaining gaps** around:
1. Organization profile legal/tax/address fields (`P03-02`).
2. Active organization switching (`GET /me/organizations`, `POST /me/active-organization`, `GET /me/business-context`) (`P03-09`).
3. Branch-level permission enforcement using `PermissionService` + `BranchAssignment` (`P03-07`), replacing static `ORGANIZATION_ROLE_PERMISSIONS` lookups in `branches.py`.
4. Subscription/entitlement enforcement hook (`EntitlementService`) (`P03-11`).
5. Unified Frontend Business Management UI & Organization Switcher (`apps/web`) (`P03-01` – `P03-12`).

---

## 2. Canonical Tables & Migration Versions

| Table | Owning Migration | Canonical Model (`apps/api/src/menu_it/database/models/`) |
|---|---|---|
| `organizations` | `0001`, `0002`, `0009` | `organization.py` (`Organization`, `OrganizationStatus`) |
| `organization_memberships` | `0009_fcd14_org_branch` | `organization_membership.py` (`OrganizationMembership`, `OrganizationRole`, `MembershipStatus`) |
| `organization_invitations` | `0009_fcd14_org_branch` | `organization_invitation.py` (`OrganizationInvitation`) |
| `restaurants` | `0001`, `0009_fcd14_org_branch` | `restaurant.py` (`Restaurant`, `RestaurantStatus`) |
| `restaurant_memberships` | `0009_fcd14_org_branch` | `restaurant_membership.py` (`RestaurantMembership`, `RestaurantRole`) |
| `branches` | `0009_fcd14_org_branch` | `branch.py` (`Branch`, `BranchStatus`) |
| `branch_assignments` | `0009_fcd14_org_branch` | `branch_assignment.py` (`BranchAssignment`, `BranchRole`) |
| `organization_settings`, `restaurant_settings` | `0009_fcd14_org_branch` | `settings.py` (`OrganizationSettings`, `RestaurantSettings`) |
| `restaurant_profiles`, `restaurant_branding`, `restaurant_weekly_hours`, `restaurant_schedule_exceptions`, `restaurant_service_configurations`, `restaurant_operational_settings`, `branch_configurations`, `branch_weekly_hours`, `branch_service_configurations`, `restaurant_publications`, `restaurant_configuration_revisions` | `0004`, `0010_fcd15_config` | `restaurant_profile.py`, `restaurant_configuration.py` |
| `roles`, `permissions`, `role_permissions`, `user_roles`, `user_profiles` | `0011_phase02_rbac_profiles` | `rbac.py`, `user_profile.py` |

---

## 3. Approved Gap List

| Gap ID | Work Package | Description |
|---|---|---|
| **G03-01** | `P03-02` | `Organization` has `legal_name`, `email`, `phone`, `website`, `country_code`, `currency_code`, `timezone`, but lacks an `organization_profiles` table/fields for `business_type`, `registration_number`, `tax_identifier`, address lines, and verification status + `GET/PUT/PATCH /organizations/{org_id}/profile`. |
| **G03-02** | `P03-04` | `Branch` uses `BranchStatus` (`active`, `inactive`, `suspended`, `archived`); verify dedicated `/branches/{branch_id}/close`, `/reopen`, `/archive` lifecycle endpoints and `branch_code` uniqueness per restaurant. |
| **G03-03** | `P03-07` | `api/v1/endpoints/branches.py` checks `ORGANIZATION_ROLE_PERMISSIONS` statically (`_check_branch_permission`), bypassing `BranchAssignment` and Phase 02 `PermissionService` for branch-scoped managers/staff. |
| **G03-04** | `P03-08` | `OrganizationSettings` & `RestaurantSettings` exist in `settings.py`, plus FCD-15 restaurant/branch configuration; add `GET/PATCH /organizations/{org_id}/settings` and `GET/PATCH /branches/{branch_id}/settings` if not exposed yet, and connect effective resolver. |
| **G03-05** | `P03-09` | No `/me/organizations`, `/me/active-organization`, `/me/business-context` endpoints or frontend `OrganizationSwitcher` component exist yet. |
| **G03-06** | `P03-11` | No `EntitlementService` interface for checking `organizations.create`, `restaurants.create`, `branches.create`, `staff.invite` plan limits before resource creation. |
| **G03-07** | `P03-12` | Add an activity history read endpoint (`GET /organizations/{org_id}/activity`) backed by `OrganizationAuditEvent` / `SecurityAuditEventModel` and wire UI timeline. |
