# Devlog-031: Phase 02 — Identity, Access & User Management

**Date:** 2026-11-28  
**Milestone / Tag:** `MENU-IT-P02`  
**Status:** Implemented & Verified  

---

## Summary
- **Core Authentication (`P02-01` – `P02-04`)**: Connected `apps/web` to the FCD-05 authentication API via `auth.service.ts` and `AuthProvider` (in-memory access token, single-flight refresh coordination, `HttpOnly` refresh cookie transport) and implemented interactive `(auth)` flows for `/login`, `/register`, `/verify-email`, `/forgot-password`, and `/reset-password`, plus `GET /api/v1/auth/email/status`.
- **Sessions, Profiles & Account Security (`P02-05`, `P02-08`, `P02-09`)**: Added `GET /api/v1/sessions/current`, `POST /api/v1/sessions/revoke-all`, `UserProfile` (`user_profiles` table) with `GET/PATCH /api/v1/identity/me/profile`, and user-scoped `/api/v1/security/events`, `/login-history`, and `/account/deactivation` endpoints, paired with `/settings/profile` and `/settings/profile/security` dashboards.
- **Configurable RBAC, Permission Engine & Staff Onboarding (`P02-06`, `P02-07`, `P02-10`)**: Added `roles`, `permissions`, `role_permissions`, and `user_roles` tables (Alembic `0011_phase02_rbac_profiles`), `RBACService` (protecting system roles), `PermissionService` (deny-by-default evaluation combining FCD policies and custom DB roles), `/api/v1/roles` & `/api/v1/permissions` endpoints, `/settings/roles`, `/staff`, and `/accept-invitation`.
