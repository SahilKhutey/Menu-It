# P13-12-12 Monitoring Runbook

- **Host & Containers**: `infrastructure/scripts/health-check.sh`, `docker compose ps`, `docker compose logs --tail=100 api web admin worker postgres redis`.
- **Metrics & Alerts**: `infrastructure/monitoring/prometheus.yml` (`/api/v1/metrics`) and `infrastructure/monitoring/alerts.yml` (`MenuItApiDown`, `MenuItHigh5xxRate`).
- **Backup Monitoring**: Verify hourly `menu-it-postgres-backup.timer` and daily `menu-it-media-backup.timer` logs.
