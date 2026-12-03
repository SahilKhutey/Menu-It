# P13-10-01 Hosting Strategy & Cost Model

- **Initial Topology**: Single Ubuntu 24.04 LTS VPS (2–4 vCPU, 4–8 GB RAM, 50–100 GB SSD) running Docker Compose + Caddy + PostgreSQL 16 + Redis 7.
- **Environment Separation**: Staging and production use isolated databases, Redis instances, storage directories/volumes, domains, and secrets.
- **Scale Triggers**: Migrate to managed PostgreSQL and S3-compatible object storage when multi-host scaling or media growth requires it.
