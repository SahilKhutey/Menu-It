# P13-09-10 Smoke and Integration Tests

- Host-side smoke verification: `infrastructure/scripts/smoke.sh` checks `API_SMOKE_URL`, `WEB_SMOKE_URL`, and `ADMIN_SMOKE_URL` with retry/timeout before updating `current-release`.
- Workflow smoke verification: `tests/deployment/smoke.py` verifies `/api/v1/health`, `/api/v1/database/health`, `/api/v1/system/info`, and `/api/v1/metrics`.
- Full E2E & Accessibility CI: `.github/workflows/e2e.yml` runs `tests/e2e/accessibility` and the full Playwright suite.
