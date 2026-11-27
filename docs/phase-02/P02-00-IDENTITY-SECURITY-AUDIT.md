# P02-00 — Identity Infrastructure & Security Readiness Audit

**Phase:** MENU-IT-P02 — Identity, Access & User Management  
**Branch:** `develop` (`cebb85a`)  
**Audit Date:** 2026-11-27  

---

## 1. Executive Summary

The Menu-It backend (`apps/api/src/menu_it`) already has a **comprehensive FCD-05 / FCD-11 / FCD-14 identity, authentication, session, multi-tenant, and security audit foundation**. Rather than rebuilding authentication or user models from scratch, Phase 02 should **extend, harden, and connect** the existing backend services and build the corresponding **Phase 02 frontend flows** in `apps/web` and `apps/admin`.

---

## 2. Existing Backend Infrastructure Inventory

| Area | Existing Implementation (`apps/api/src/menu_it/...`) | Status |
|---|---|---|
| **User Model** | `database/models/user.py` (`User`, `UserStatus`: `pending_verification`, `active`, `locked`, `suspended`, `deactivated`, `normalized_email` unique constraint, `email_verified`, `failed_login_attempts`, `locked_until`). | Implemented |
| **Password Security** | `credentials/hashing.py` (`argon2.PasswordHasher` Argon2id: `time_cost=3`, `memory_cost=65536`, `parallelism=2`, `hash_len=32`, `salt_len=16`), `perform_dummy_verification()` for constant-time mitigation, `needs_rehash()`, `database/models/credential.py`. | Implemented |
| **Auth Endpoints** | `api/v1/endpoints/auth.py`: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/email/verify`, `POST /auth/email/resend`, `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/password/change`. | Implemented |
| **JWT & Cookies** | `auth/dependencies.py`, `auth/principal.py`, `authentication/tokens.py`, `authentication/service.py`. Sets `menu_it_refresh` `HttpOnly` cookie (`path="/api/v1/auth"`, configurable `secure`, `samesite`, `domain`). | Implemented (note: `login` and `refresh` also return `refresh_token` in JSON body for non-browser clients—review browser CSRF/cookie policy). |
| **Sessions & Rotation** | `database/models/session.py` (`UserSession`, `RefreshTokenRecord` with `family_id`, `is_consumed`, `token_hash` unique constraint), `sessions/service.py` (atomic `SELECT ... FOR UPDATE` rotation + token reuse detection + family revocation), `api/v1/endpoints/sessions.py` (`GET /sessions`, `DELETE /sessions/{session_id}`). | Implemented |
| **Verification & Recovery** | `database/models/verification.py` (`EmailVerificationToken`), `verification/service.py`, `database/models/recovery.py` (`PasswordResetToken`), `recovery/service.py`. | Implemented |
| **RBAC & Permissions** | `authorization/permissions.py` (`Permission` StrEnum with `resource:action` tokens), `authorization/policies.py` (`ORGANIZATION_ROLE_PERMISSIONS`, `RESTAURANT_ROLE_PERMISSIONS`, `PLATFORM_ROLE_PERMISSIONS`), `authorization/evaluator.py`, `authorization/dependencies.py` (`require_permission`, `require_platform_role`). | Implemented (static policy matrix; DB-backed custom `roles`/`permissions`/`role_permissions` tables not yet implemented). |
| **Multi-Tenancy & Invitations** | `database/models/organization_membership.py` (`OrganizationMembership`, `OrganizationRole`), `database/models/restaurant_membership.py`, `database/models/branch_assignment.py`, `database/models/platform.py` (`PlatformMembership`, `PlatformRole`), `database/models/organization_invitation.py` (`OrganizationInvitation`), `services/membership_and_invitation.py`, `tenancy/dependencies.py`. | Implemented |
| **Identity / Profile** | `api/v1/endpoints/identity.py` (`GET /identity/me`, `PATCH /identity/me` updating `display_name`). | Partial |
| **Security Audit** | `database/models/security_audit.py` (`SecurityAuditEventModel`, append-only indexes on `occurred_at`, `organization_id`, `actor_user_id`, `event_type`, `outcome`, `correlation_id`). | Implemented |
| **Tests** | `tests/integration/test_registration_flow.py`, `test_login_flow.py`, `test_refresh_rotation.py`, `test_password_recovery.py`, `test_session_lifecycle.py`, `test_identity_tenant_security_chain.py`, `tests/security/test_authentication_security.py`, `test_api_tenant_security.py`, `test_rls_isolation.py`. | Implemented |

---

## 3. Gap Analysis Against Phase 02 Work Packages (`P02-01` – `P02-10`)

| Work Package | Backend Gaps | Frontend Gaps (`apps/web`, `apps/admin`) |
|---|---|---|
| **P02-01 Registration** | `RegisterRequest` uses `display_name`; verify if `first_name`/`last_name` or `display_name` is canonical. | No `/register` page, `RegisterForm`, `PasswordStrength`, or `auth.service.ts`. |
| **P02-02 Login** | `login` returns `refresh_token` in JSON body alongside `HttpOnly` cookie; verify CSRF protection on cookie-authenticated endpoints. | No `/login` page, `AuthProvider`, `useAuth`, or protected-route redirect handling. |
| **P02-03 Email Verification** | Missing `GET /auth/email/status` if needed by UI. | No `/verify-email` page or resend-verification UI. |
| **P02-04 Password Recovery** | Existing `/password/forgot`, `/password/reset`, `/password/change` present. | No `/forgot-password` or `/reset-password` pages. |
| **P02-05 Session Management** | Missing `GET /sessions/current` and `POST /sessions/revoke-all` (currently `POST /auth/logout-all` exists). | No active-sessions list or single/all session revocation UI. |
| **P02-06 Role Management** | `roles`, `permissions`, `role_permissions`, `user_roles` DB tables and `/roles` CRUD endpoints do not exist yet (policies are static Python dicts in `authorization/policies.py`). | No `/settings/roles` UI (`RoleTable`, `RoleForm`, `RoleAssignmentDialog`). |
| **P02-07 Permission Engine** | `Permission` enum uses `resource:action` (`:` delimiter) vs Phase 02 spec `resource.action` (`.` delimiter); keep `:` as canonical FCD-05 standard and extend with DB-backed custom role evaluation + cache invalidation. | No `usePermissions` hook or permission-aware UI gating. |
| **P02-08 User Profiles** | No `user_profiles` table (`first_name`, `last_name`, `phone_number`, `avatar_url`, `timezone`, `locale`) or `/users/me/avatar` endpoints; only `GET/PATCH /identity/me`. | No `/settings/profile` UI (`ProfileForm`, `AvatarUpload`). |
| **P02-09 Account Security** | Missing user-facing `GET /security/events`, `GET /security/login-history`, and account deactivation/reactivation endpoints. | No `/settings/profile/security` dashboard UI. |
| **P02-10 Staff Invitations** | `OrganizationInvitation` covers org-level invitations; branch-scoped `branch_id` / `restaurant_id` invitation scoping and `/invitations/accept` UX need verification against `organizations.py`. | No `/staff`, `/staff/invitations`, or `/accept-invitation` UI. |

---

## 4. Architectural Decisions & Preservation Rules

1. **Preserve FCD-05 Identity & Session Core**: Do not replace `User`, `UserSession`, `RefreshTokenRecord`, `AuthenticationService`, `SessionService`, or `credentials/hashing.py`.
2. **Preserve `resource:action` Permission Convention**: `Permission` in `authorization/permissions.py` already uses `:` (`menu:read`, `staff:invite`, etc.). Keep `:` consistently across backend and frontend.
3. **Browser Cookie & CSRF Strategy**: Keep `menu_it_refresh` in an `HttpOnly`, `SameSite=lax` (or `strict` in same-origin prod) cookie; enforce CSRF/Origin validation on `/auth/refresh` and cookie-backed state changes; never store refresh tokens in `localStorage`/`sessionStorage` on the frontend.
4. **Extend RBAC Incrementally**: Add DB tables (`roles`, `permissions`, `role_permissions`, `user_roles`) via a new Alembic migration that seeds from `ORGANIZATION_ROLE_PERMISSIONS` / `RESTAURANT_ROLE_PERMISSIONS` / `PLATFORM_ROLE_PERMISSIONS` so existing FCD-05/14/15 behavior remains 100% backward compatible.

---

## 5. Immediate Next Steps

1. Confirm whether to execute **Phase 01 Batch 1 (`P01-01` Application Shell, `P01-02` Navigation, `P01-03` Layout Engine)** first (so Phase 02 `(auth)` and `(dashboard)` UIs have the shell/layouts to mount into), or start **Phase 02 Batch 1 (`P02-01` – `P02-04`)** backend + frontend in parallel.
