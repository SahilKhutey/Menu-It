# P13-09-12 Deployment Observability

- Reverse proxy routing (`infrastructure/proxy/nginx.conf`): routes `/api/` -> `menu_api` (`api:8000`), `/admin` -> `menu_admin` (`admin:3001`), and `/` -> `menu_web` (`web:3000`), with structured timing logs (`rt`, `uct`, `uht`, `urt`).
- Health & telemetry endpoints: `/api/v1/health`, `/api/v1/health/live`, `/api/v1/database/health`, `/api/v1/health/dependencies`, `/api/v1/metrics`.
- Host release state tracked in `/opt/menu-it/current-release` and `/opt/menu-it/previous-release`.
