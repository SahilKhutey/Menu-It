# P13-11-09 Restore Automation

- `infrastructure/scripts/restore-postgres-test.sh`: decrypts `.age` dump (if encrypted), starts an isolated `postgres:16-alpine` container (`menu-it-restore-test`), restores via `pg_restore --no-owner --no-privileges --exit-on-error`, and leaves the container ready for inspection.
- `infrastructure/scripts/restore-media-test.sh`: restores latest `restic` snapshot into `/tmp/menu-it-media-restore`.
