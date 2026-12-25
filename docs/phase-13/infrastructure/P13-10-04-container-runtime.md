# P13-10-04 Container Runtime

- Docker Engine + Buildx + Compose plugin installed from official Docker Ubuntu apt repository.
- Compose stack (`infrastructure/compose/compose.menu-it.production.yaml`) defines `proxy`, `web`, `admin`, `api`, `worker`, `postgres`, and `redis` with explicit health checks and `restart: unless-stopped`.
