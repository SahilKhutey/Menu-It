# P13-10-14 Infrastructure as Code

Version-controlled infrastructure layout under `infrastructure/`:
- `compose/`: `compose.menu-it.production.yaml`, `compose.staging.yaml`, `.env.production.example` (plus legacy references retained until migration completes)
- `proxy/`: `Caddyfile`, `nginx.conf`
- `scripts/`: `host-bootstrap.sh`, `backup-postgres.sh`, `restore-postgres.sh`, `deploy.sh`, `pre-deploy-backup.sh`, `smoke.sh`, `rollback.sh`, `health-check.sh`
- `monitoring/`: `prometheus.yml`, `alerts.yml`
