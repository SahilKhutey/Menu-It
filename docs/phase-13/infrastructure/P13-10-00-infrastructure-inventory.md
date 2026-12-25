# P13-10-00 Infrastructure Inventory & Compatibility Audit

## Active Runtime Findings
- **API Settings (`apps/api/src/menu_it/core/config.py`)**: `Settings` uses `case_sensitive=False`, so `FILE_STORAGE_BACKEND` and `FILE_STORAGE_ROOT` map directly to `file_storage_backend` and `file_storage_root` (`LocalFileStorage(root=settings.file_storage_root)`).
- **Worker Entrypoint (`apps/api/src/menu_it/platform/jobs/worker.py`)**: Active ARQ worker class is `menu_it.platform.jobs.worker.WorkerSettings` (`queue_name = "menu-it:jobs:default"`, registers `notification.send`, `file.process`, `menu.rebuild`), executed via `arq menu_it.platform.jobs.worker.WorkerSettings` with `PYTHONPATH=src`.
- **Frontend API Config (`apps/web/src/config/api.config.ts`)**: Reads `API_BASE_URL` or `NEXT_PUBLIC_API_BASE_URL`, defaulting to `http://localhost:8000/api/v1`.
- **Next.js Standalone Output**: Both `apps/web/next.config.mjs` and `apps/admin/next.config.mjs` enable `output: 'standalone'` on Linux, matching `apps/web/Dockerfile` and `apps/admin/Dockerfile`.

## Active Infrastructure Artifacts
- Production Compose: `infrastructure/compose/compose.menu-it.production.yaml`
- Staging Override: `infrastructure/compose/compose.staging.yaml`
- Reverse Proxy: `infrastructure/proxy/Caddyfile` (automatic TLS) and `infrastructure/proxy/nginx.conf`
- Monitoring: `infrastructure/monitoring/prometheus.yml` and `infrastructure/monitoring/alerts.yml`
