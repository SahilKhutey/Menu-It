# P13-11-03 PostgreSQL Point-in-Time Recovery (PITR)

- Tooling choice: `pgBackRest` for base backups and WAL archiving to independent object storage.
- Staging rehearsal required before enabling `wal_level`, `archive_mode`, and `archive_command` on production PostgreSQL.
- Target sequence: base backup -> WAL replay to target timestamp on isolated PostgreSQL -> verify business integrity -> approve promotion.
