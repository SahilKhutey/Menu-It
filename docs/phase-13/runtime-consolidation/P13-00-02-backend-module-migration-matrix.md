# P13-00-02 — Backend Module Migration Matrix

| Legacy Module (`backend/app/modules/*`) | Feature | Authoritative Target (`apps/api/src/menu_it/*`) | Classification | Verification Status |
| :--- | :--- | :--- | :--- | :--- |
| `identity` | Auth, sessions, users | `api/v1/endpoints/auth.py`, `identity.py`, `sessions.py` | Superseded | `PASSED` (`pytest` auth/identity) |
| `organizations` | Orgs & memberships | `api/v1/endpoints/organizations.py`, `services/organization_*.py` | Superseded | `PASSED` (`test_phase03_services.py`) |
| `restaurants` | Restaurants & branches | `api/v1/modules/restaurants/`, `endpoints/branches.py` | Superseded | `PASSED` (`test_restaurant_lifecycle.py`) |
| `menus`, `categories`, `food_items`, `customization`, `pricing`, `components` | Menu catalog, variants, add-ons, pricing | `database/models/menu.py`, `services/menu_management.py`, `endpoints/menus.py` | Superseded (Phase 05) | `PASSED` (`test_phase05_menu_domain.py`) |
| `themes`, `layouts`, `editor`, `rendering` | Branding, appearance, live studio preview | `services/restaurant_configuration.py`, `endpoints/restaurant_studio.py` | Superseded (Phase 04) | `PASSED` (`test_phase04_config.py`) |
| `publishing` | Public menu publishing & QR | `services/publishing.py`, `endpoints/publishing.py` | Superseded (Phase 06) | `PASSED` (`test_phase06_publishing.py`) |
| `media` | File uploads & storage | `api/v1/endpoints/files.py`, `platform/storage/` | Superseded | `PASSED` |
| `licensing` | Plans & entitlements | `services/entitlement_service.py`, `services/billing.py` | Superseded (Phase 03/09) | `PASSED` (`test_phase09_payments_billing.py`) |
| `analytics` | BI reporting | `services/analytics_admin.py`, `endpoints/analytics_admin.py` | Superseded (Phase 12) | `PASSED` (`test_phase12_analytics_admin.py`) |
