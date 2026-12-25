# P13-09-11 Rollback and Recovery

## Application Rollback (`infrastructure/scripts/rollback.sh`)
- Reads `previous-release` (40-char SHA), pulls the previous images, runs `docker compose up -d --remove-orphans`, verifies via `smoke.sh`, and updates `current-release`.

## Database Recovery Policy
- Application rollback and database recovery are separate operations.
- Pre-deployment backups are created and validated via `pg_restore --list` in `infrastructure/scripts/pre-deploy-backup.sh`.
- If a schema migration is backward-incompatible with the previous release, restore from the verified backup under explicit operational approval rather than running `alembic downgrade`.
