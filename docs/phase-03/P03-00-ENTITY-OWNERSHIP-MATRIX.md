# P03-00 — Entity Ownership Matrix

| Entity / Concept | Owning Phase / FCD | Canonical Table / Model | Phase 03 Action |
|---|---|---|---|
| **Organization (Tenant)** | FCD-04 / FCD-14 | `organizations` (`Organization`) | Reuse; do not duplicate |
| **Organization Profile** | Phase 03 (`P03-02`) | `organization_profiles` (new) | Add legal/tax/address profile linked 1:1 to `organizations.id` |
| **Organization Membership** | FCD-14 | `organization_memberships` (`OrganizationMembership`) | Reuse; connect to Phase 02 RBAC & membership lifecycle |
| **Organization Invitation** | FCD-14 / Phase 02 | `organization_invitations` (`OrganizationInvitation`) | Reuse; extend with optional restaurant/branch assignment metadata if needed |
| **Restaurant** | FCD-14 | `restaurants` (`Restaurant`) | Reuse; enforce `EntitlementService` on creation |
| **Restaurant Membership** | FCD-14 | `restaurant_memberships` (`RestaurantMembership`) | Reuse |
| **Restaurant Profile, Branding, Hours, Config, Publications** | FCD-15 | `restaurant_profiles`, `restaurant_branding`, `restaurant_weekly_hours`, etc. | Reuse as-is; never duplicate |
| **Branch** | FCD-14 | `branches` (`Branch`) | Reuse; composite FK `(organization_id, restaurant_id)` already enforced |
| **Branch Assignment** | FCD-14 | `branch_assignments` (`BranchAssignment`) | Reuse; integrate with `PermissionService` in `P03-07` |
| **Roles & Permissions** | Phase 02 (`P02-06`/`P02-07`) | `roles`, `permissions`, `role_permissions`, `user_roles` | Reuse |
| **Audit & Outbox Events** | FCD-10 / FCD-11 | `event_outbox`, `organization_audit_events`, `security_audit_events` | Reuse |
