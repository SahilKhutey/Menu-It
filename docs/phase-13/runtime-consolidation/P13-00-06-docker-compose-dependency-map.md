# P13-00-06 — Docker & Compose Dependency Map

- **Local Development (`compose.yaml`)**:
  - `api` -> `apps/api/Dockerfile` (`uvicorn menu_it.main:app --app-dir src`) -> `postgres` (`postgres:17`, `menu_it` DB).
  - `web` -> `apps/web/Dockerfile` (`3000:3000`, `NEXT_PUBLIC_API_URL=http://api:8000/api/v1`).
  - `admin` -> `apps/admin/Dockerfile` (`3001:3001`, `NEXT_PUBLIC_API_URL=http://api:8000/api/v1`).
  - `redis` (`redis:7-alpine`, optional `redis` profile).
- **Production (`infrastructure/compose/compose.production.yaml`)**:
  - `reverse_proxy` (`nginx:1.25-alpine`) -> `web` + `admin` + `api` (`ghcr.io/<owner>/menu-it-*:tag`) -> `postgres` (`postgres:17-alpine`, `database_net` internal network).
- **Deprecated Dockerfiles**: `infrastructure/docker/{backend,frontend,worker}.Dockerfile` (no longer referenced).
