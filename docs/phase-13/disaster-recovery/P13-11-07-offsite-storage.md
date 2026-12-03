# P13-11-07 Off-Site Storage

- Remote structure under `menu-it-backups/{production,staging}/{postgres,media,wal,manifests,recovery-reports}`.
- Production server credentials (`rclone` / `restic`) must be scoped so compromised app hosts cannot delete historical backups (object versioning / object lock recommended).
