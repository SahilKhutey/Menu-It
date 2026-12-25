# Release Checklist & Quality Gates

**Menu-It Operational Documentation**

## Pre-Release Verification

- [ ] Codebase passes `.github/workflows/ci.yml` (`repository-validation`, `backend-quality`, `frontend-quality`, `database-integration`, and `security-scan`).
- [ ] Backend formatting and lint pass (`ruff format --check src tests` and `ruff check src tests` in `apps/api`).
- [ ] Backend automated suite passes (`python -m pytest tests/` in `apps/api`).
- [ ] Single Alembic migration head verified (`alembic heads` → `0021_unify_rls_phase11_12 (head)`) and clean `alembic upgrade head` succeeds.
- [ ] Frontend formatting, lint, typecheck, unit tests, and production builds pass (`pnpm format:check`, `pnpm -r lint`, `pnpm -r typecheck`, `pnpm test`, `pnpm build`).
- [ ] Playwright Chromium E2E and WCAG 2.2 AA accessibility scans pass against a freshly migrated stack.
- [ ] Production secrets and HTTPS origins verified (`PUBLIC_WEB_BASE_URL`, `CORS_ORIGINS`, `AUTH_SECRET_KEY`, `INTEGRATION_ENCRYPTION_KEY`, `PAYMENT_WEBHOOK_SECRET`, SMTP, S3/R2, optional Razorpay).
- [ ] Verification report updated in `docs/mvp/phase-08-verification-report.md` and release decisions recorded in `docs/decisions/decision-register.md`.

## Release Execution

- [ ] Merge approved `develop` changes into `main`.
- [ ] Confirm `.github/workflows/build-images.yml` builds and publishes `menu-it-api`, `menu-it-web`, and `menu-it-admin` to GHCR (note: `NEXT_PUBLIC_SITE_URL` is passed to `web`).
- [ ] Confirm `.github/workflows/deploy-staging.yml` deploys and smoke-tests the target 40-char commit SHA.
- [ ] Trigger `.github/workflows/deploy-production.yml` with the exact staging-verified `commit_sha` and `YES_DEPLOY_PROD`.
- [ ] Confirm `tests/deployment/smoke.py` passes against `PROD_API_URL` and `GET /api/v1/health/platform` returns `200`.
- [ ] Confirm `outbox-worker` (`python -m menu_it.worker`) and `worker` (`arq menu_it.platform.jobs.worker.WorkerSettings`) are running cleanly.
