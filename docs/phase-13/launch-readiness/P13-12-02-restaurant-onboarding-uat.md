# P13-12-02 Restaurant Onboarding UAT

- **Automated UAT Suite**: `apps/api/tests/uat/test_restaurant_onboarding.py`
  - `test_uat_health_and_system_endpoints`: verifies `/api/v1/health`, `/api/v1/health/live`, `/api/v1/system/info`.
  - `test_uat_onboarding_requires_authentication`: verifies unauthenticated `POST /api/v1/organizations` and `POST /api/v1/restaurants` return `401`/`403`.
  - `test_uat_authorized_owner_can_access_organization_and_restaurant`: verifies owner membership and organization scoping.
- **Staging Manual UAT (`UAT-ONB-001`)**: Register -> Verify -> Login -> Create Organization -> Add Restaurant & Branch -> Configure Profile/Branding -> Re-login persistence check.
