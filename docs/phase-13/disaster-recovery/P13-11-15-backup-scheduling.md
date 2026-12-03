# P13-11-15 Backup Scheduling

Systemd units in `infrastructure/systemd/`:
- `menu-it-postgres-backup.service` + `menu-it-postgres-backup.timer` (hourly)
- `menu-it-media-backup.service` + `menu-it-media-backup.timer` (daily)
- `backup.env.example` -> `/etc/menu-it/backup.env` (`root:root`, `chmod 600`)
