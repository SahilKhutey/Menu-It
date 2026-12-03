# P13-11-01 Backup Policy

- **Layer A**: Hourly `pg_dump -Fc` logical backups, `age`-encrypted, SHA-256 checksummed, uploaded off-host via `rclone`.
- **Layer B**: Continuous WAL archiving / PITR via `pgBackRest` (to be enabled and verified on staging before production cutover).
- **Media**: Daily `restic` encrypted backups of `/opt/menu-it/storage`.
- **Core Rule**: A backup is not considered reliable until it has been restored into an isolated instance and verified.
