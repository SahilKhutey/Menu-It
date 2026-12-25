# P13-11-00 Recovery Requirements & Asset Inventory

- **Target RPO**: `<= 1 hour` (planning target, requires hourly backups + WAL/PITR once enabled)
- **Target RTO**: `<= 4 hours` (planning target)

| Asset | Criticality | Recovery Method |
|---|---|---|
| PostgreSQL database | Critical | Logical backup (`pg_dump -Fc`) + WAL/PITR |
| Uploaded images & documents | High | Restic encrypted incremental backup |
| Redis cache / ARQ queue | Medium / High | Rebuild from PostgreSQL + replay durable outbox records |
| Application images | High | Immutable GHCR digests |
| Secrets & environment | Critical | Separate encrypted recovery vault |
