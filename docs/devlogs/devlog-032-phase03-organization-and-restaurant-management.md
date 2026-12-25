# Devlog-032: Phase 03 — Organization & Restaurant Management

**Date:** 2026-11-28  
**Milestone / Tag:** `Phase-03`  
**Status:** Implemented & Verified  

---

## Summary
- **Organization Profile, Settings & Activity (`P03-02`, `P03-08`, `P03-12`)**: Added `OrganizationProfile` (`organization_profiles` table via Alembic `0012_phase03_org_profiles` with PostgreSQL `FORCE ROW LEVEL SECURITY`), `GET/PUT/PATCH /api/v1/organizations/{organization_id}/profile`, `/profile/submit-verification`, `GET/PATCH /organizations/{organization_id}/settings`, `GET /organizations/{organization_id}/activity`, and corresponding Next.js App Router pages.
- **Branch-Scoped Authorization & Entitlements (`P03-07`, `P03-11`)**: Updated `branches.py` with `_require_branch_scope_permission` so `BranchAssignment` (`branch_manager`, `branch_staff`) is enforced per branch ID rather than granting cross-branch access; added `EntitlementService` to enforce active organization status and configurable plan limits (`restaurants.create`, `branches.create`, `staff.invite`).
- **Organization Switching (`P03-09`)**: Added `BusinessContextService`, `/api/v1/me/organizations`, `/me/active-organization`, `/me/business-context`, `OrganizationContextProvider` (clearing subordinate restaurant/branch state on switch and guarding against out-of-order responses), and `OrganizationSwitcher` in the dashboard header.
