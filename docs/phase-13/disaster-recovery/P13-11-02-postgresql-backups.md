# P13-11-02 PostgreSQL Backups

Implemented in `infrastructure/scripts/backup-postgres.sh`:
1. Executes `pg_dump -Fc` against the `postgres` Compose service.
2. Validates archive readability with `pg_restore --list`.
3. Encrypts with `age` public key (`AGE_RECIPIENT`) when configured and removes raw dump.
4. Generates `.sha256` checksum and uploads via `rclone copy` + `rclone check --one-way` when `BACKUP_REMOTE` is configured.
