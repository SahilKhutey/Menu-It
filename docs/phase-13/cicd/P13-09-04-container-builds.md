# P13-09-04 Container Builds

Active service Dockerfiles:
- `apps/api/Dockerfile` (context `apps/api`): Python 3.12-slim multi-stage build, copies `src/`, `alembic.ini`, and `alembic/`, exposes `8000`, healthcheck `/api/v1/health`.
- `apps/web/Dockerfile` (context `.`): Node 22-alpine multi-stage build, `next build` with `output: 'standalone'`, exposes `3000`.
- `apps/admin/Dockerfile` (context `.`): Node 22-alpine multi-stage build, `next build` with `output: 'standalone'`, exposes `3001`.

Verified `apps/web/public` and `apps/admin/public` directories exist on disk for `COPY` stages.
