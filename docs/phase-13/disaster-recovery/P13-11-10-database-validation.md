# P13-11-10 Database Validation

- Executed via `infrastructure/scripts/recovery-health-check.sh` running `infrastructure/scripts/verify-restored-database.sql` against the isolated container.
- Checks database availability, `alembic_version` revision, unvalidated foreign-key constraints (`NOT convalidated`), database size, and schema/index inventory.
- Must be paired with application startup and tenant-isolation verification before traffic cutover.
