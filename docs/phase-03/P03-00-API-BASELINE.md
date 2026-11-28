# P03-00 — API Baseline

## Existing FCD-14 / FCD-15 Endpoints (`apps/api/src/menu_it/api/v1/endpoints/`)
- **Organizations (`organizations.py`)**:
  - `POST /api/v1/organizations` (create/provision)
  - `GET /api/v1/organizations` (list user's organizations)
  - `GET /api/v1/organizations/{organization_id}`
  - `PATCH /api/v1/organizations/{organization_id}`
  - `POST /api/v1/organizations/{organization_id}/suspend`, `/reactivate`, `/archive` (lifecycle)
  - `GET /api/v1/organizations/{organization_id}/members`, `PATCH .../members/{user_id}`, `DELETE .../members/{user_id}`
  - `POST /api/v1/organizations/{organization_id}/transfer-ownership`
  - `POST /api/v1/organizations/{organization_id}/invitations`, `GET .../invitations`, `DELETE .../invitations/{invitation_id}`, `POST /organizations/invitations/accept`
  - `POST /api/v1/organizations/{organization_id}/restaurants`, `GET .../restaurants`
- **Restaurants (`modules/restaurants/router.py` & `restaurant_configuration.py`)**:
  - Restaurant CRUD & FCD-15 profile, branding, hours, service modes, operational settings, branch overrides, and public profile publishing.
- **Branches (`branches.py`)**:
  - `GET /api/v1/branches/{branch_id}`, `PATCH /api/v1/branches/{branch_id}`
  - Branch lifecycle & `BranchAssignment` management endpoints.

## New Endpoints Required in Phase 03
- `GET/PUT/PATCH /api/v1/organizations/{organization_id}/profile` (`P03-02`)
- `GET/PATCH /api/v1/organizations/{organization_id}/settings` (`P03-08`)
- `GET /api/v1/organizations/{organization_id}/activity` (`P03-12`)
- `GET /api/v1/me/organizations`, `POST /api/v1/me/active-organization`, `GET /api/v1/me/business-context` (`P03-09`)
