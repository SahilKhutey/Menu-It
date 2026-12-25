# P13-10-07 PostgreSQL Deployment

- `postgres:16-alpine` with persistent `postgres_data` volume and `pg_isready` health check.
- Backup script: `infrastructure/scripts/backup-postgres.sh` (`pg_dump -Fc`, `pg_restore --list` verification, SHA-256 checksum).
- Restore script: `infrastructure/scripts/restore-postgres.sh` (requires `CONFIRM_RESTORE=YES_RESTORE_DB` and checksum validation).
- Migrations run via one-off `api` container (`alembic upgrade head`) during deployment.
