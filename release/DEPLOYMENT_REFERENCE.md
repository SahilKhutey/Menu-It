# Menu-It v0.1.0 — Deployment Reference & Operating Guide

## Overview

This document specifies the authoritative topology, environment variables, health probes, packaging commands, and container security model for deploying Menu-It `v0.1.0` (`deployment/docker-compose.yml`, `deployment/.env.example`, and `apps/*/Dockerfile`).

---

## Topology

1. **API Service (`menu-it-api`):** FastAPI asynchronous service (`apps/api/Dockerfile`) on port `8000`.
2. **Customer & Merchant Web (`menu-it-web`):** Next.js 15.5 App Router standalone server (`apps/web/Dockerfile`) on port `3000`.
3. **Admin Web (`menu-it-admin`):** Next.js 15.5 App Router standalone server (`apps/admin/Dockerfile`) on port `3001`.
4. **Background Worker (`menu-it-worker`):** ARQ async worker (`python -m menu_it.worker`) executing background jobs and notifications.
5. **PostgreSQL 17 (`menu-it-postgres`):** Primary multi-tenant relational database with RLS policies (`0001`–`0024_ci_org_rest_status_ck`).
6. **Redis 7 (`menu-it-redis`):** In-memory caching, rate limiting, and distributed job broker (`appendonly yes`).
7. **Reverse Proxy (optional):** `infrastructure/proxy/Caddyfile` terminating TLS and setting HSTS/security headers for `{$WEB_DOMAIN}`, `{$ADMIN_DOMAIN}`, and `{$API_DOMAIN}`.

---

## Environment Configuration

Copy `deployment/.env.example` to `.env` alongside `deployment/docker-compose.yml` and replace all placeholder secrets (generate secrets independently with `openssl rand -hex 32`).

### Backend API & Worker (`apps/api`)

| Variable                                  | Required | Default                | Purpose                                                               |
| :---------------------------------------- | :------: | :--------------------- | :-------------------------------------------------------------------- |
| `APP_ENV`                                 |   Yes    | `production`           | Environment tier (`development`, `test`, `staging`, `production`)     |
| `APP_DEBUG`                               |   Yes    | `false`                | Must be `false` in production (enforced by settings validator)        |
| `DOCS_ENABLED`                            |    No    | `false`                | Enables `/docs` and OpenAPI UI when `true`                            |
| `DATABASE_URL`                            |   Yes    | -                      | Async PostgreSQL URL (`postgresql+asyncpg://...`)                     |
| `REDIS_URL`                               |   Yes    | `redis://redis:6379/0` | Redis connection URL                                                  |
| `AUTH_SECRET_KEY`                         |   Yes    | -                      | Cryptographic secret for signing JWTs (min 32 chars)                  |
| `AUTH_COOKIE_SECURE`                      |    No    | `true`                 | Sets `Secure` attribute on auth cookies                               |
| `INTEGRATION_ENCRYPTION_KEY`              |   Yes    | -                      | Key encrypting tenant payment/integration secrets at rest             |
| `PAYMENT_WEBHOOK_SECRET`                  |   Yes    | -                      | Webhook HMAC secret for Razorpay signature verification               |
| `PUBLIC_WEB_BASE_URL`                     |   Yes    | -                      | Canonical public URL of the web app (used in links & callbacks)       |
| `CORS_ORIGINS`                            |   Yes    | -                      | Exact comma-separated origin allowlist (`*` is rejected)              |
| `FILE_STORAGE_BACKEND`                    |    No    | `s3`                   | `s3` for multi-replica production; `local` for single-host pilot only |
| `FILE_STORAGE_ROOT`                       |    No    | `/app/storage`         | Local filesystem mount path when using local storage                  |
| `FILE_STORAGE_S3_BUCKET`                  |   Cond   | `""`                   | S3/R2 bucket name when `FILE_STORAGE_BACKEND=s3`                      |
| `FILE_STORAGE_S3_REGION`                  |    No    | `ap-south-1`           | S3 region                                                             |
| `FILE_STORAGE_S3_ENDPOINT_URL`            |    No    | `""`                   | Custom S3-compatible endpoint URL (optional)                          |
| `FILE_STORAGE_S3_ACCESS_KEY`              |   Cond   | `""`                   | S3 access key ID                                                      |
| `FILE_STORAGE_S3_SECRET_KEY`              |   Cond   | `""`                   | S3 secret access key                                                  |
| `NOTIFICATION_EMAIL_ENABLED`              |    No    | `true`                 | Enables outbound email notifications                                  |
| `NOTIFICATION_EMAIL_PROVIDER`             |    No    | `smtp`                 | `console`, `memory`, or `smtp`                                        |
| `NOTIFICATION_DEFAULT_FROM`               |    No    | `noreply@menuit.dev`   | Sender email address for transactional emails                         |
| `SMTP_HOST` / `SMTP_PORT`                 |   Cond   | `""` / `587`           | SMTP relay host and port when provider is `smtp`                      |
| `SMTP_USERNAME` / `SMTP_PASSWORD`         |    No    | `""`                   | Optional SMTP credentials                                             |
| `SMTP_USE_TLS` / `SMTP_USE_SSL`           |    No    | `true` / `false`       | Transport encryption flags for SMTP                                   |
| `PAYMENT_PROVIDER`                        |    No    | `cash`                 | `cash` or `razorpay`                                                  |
| `PAYMENT_GATEWAY_MODE`                    |    No    | `disabled`             | `disabled`, `sandbox`, or `live`                                      |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` |   Cond   | `""`                   | Required when `PAYMENT_GATEWAY_MODE=live`                             |
| `LOG_LEVEL`                               |    No    | `INFO`                 | Structured logging verbosity                                          |

### Frontend Applications (`apps/web` & `apps/admin`)

| Variable                   | Required | Purpose                                                                |
| :------------------------- | :------: | :--------------------------------------------------------------------- |
| `API_BASE_URL`             |    No    | Internal SSR API base URL (e.g., `http://api:8000/api/v1` in Compose)  |
| `NEXT_PUBLIC_API_BASE_URL` |   Yes    | Public browser API base URL (e.g., `https://api.example.com/api/v1`)   |
| `NEXT_PUBLIC_SITE_URL`     |   Yes    | Canonical public site URL for `apps/web` (`metadata`, sitemaps, links) |
| `NODE_ENV`                 |   Yes    | Set to `production` in container builds                                |
| `PORT`                     |    No    | `3000` for `apps/web`, `3001` for `apps/admin`                         |

---

## Health, Readiness & System Probes

- **Health Check:** `GET /api/v1/health` (HTTP 200 OK)
- **Liveness Probe:** `GET /api/v1/health/live` (HTTP 200 OK — used by Compose healthcheck)
- **Readiness Probe:** `GET /api/v1/health/ready` (HTTP 200 OK or 503)
- **Platform Subcomponent Health:** `GET /api/v1/health/platform` (checks database, storage, notifications, Redis, jobs)
- **Dependency Health:** `GET /api/v1/health/dependencies` (sanitized dependency report)
- **Database Health:** `GET /api/v1/database/health` (HTTP 200 OK or 503)
- **System Information:** `GET /api/v1/system/info` (HTTP 200 OK)
- **Runtime Capabilities:** `GET /api/v1/system/capabilities` (non-secret feature flags, defaults, and active modules)
- **Telemetry Metrics:** `GET /api/v1/metrics` (Prometheus text format)

---

## Application Package Workflow

Build and verify the reproducible deployment bundle (wheel with Jinja2 templates, OpenAPI schema, runtime capabilities, migration head metadata, frontend build IDs, deployment configs, `manifest.json`, and SHA-256 `CHECKSUMS.txt`):

```bash
pnpm package
pnpm package:verify
```

Equivalent `Makefile` and Python commands:

```bash
make package
make package-verify
pnpm openapi:export
python scripts/build_app_package.py --update-release
```

Database schema migrations run from the repository root or `apps/api`:

```bash
alembic -c apps/api/alembic.ini upgrade head
```

---

## Container Security Model

- All services run with `no-new-privileges:true` and `cap_drop: [ALL]` in `deployment/docker-compose.yml`.
- API/worker image runs as non-root `appuser` (UID `1001`, GID `1001`).
- Web and admin images run as non-root Alpine system user `appuser`.
- Ports bind to `127.0.0.1` by default behind the reverse proxy (`infrastructure/proxy/Caddyfile`).
- Both `apps/web` and `apps/admin` emit security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`) and disable `X-Powered-By`.
