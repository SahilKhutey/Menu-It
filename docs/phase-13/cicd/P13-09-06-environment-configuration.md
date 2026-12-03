# P13-09-06 Environment Configuration

- Active production Compose stack: `infrastructure/compose/compose.menu-it.production.yaml`
- Services: `api` (`8000`), `web` (`3000`), `admin` (`3001`), `postgres` (`postgres:16-alpine`), `redis` (`redis:7-alpine`).
- Host env file: configurable via `${RUNTIME_ENV_FILE:-/opt/menu-it/.env.production}` (never committed to Git).
- Required variables include `APP_ENV`, `APP_DEBUG`, `DATABASE_URL` (URL-encoded password), `REDIS_URL`, `AUTH_SECRET_KEY`, `AUTH_COOKIE_SECURE=true`, `AUTH_COOKIE_SAMESITE`, and `CORS_ORIGINS`.
