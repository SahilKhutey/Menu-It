# P13-10-13 Monitoring & Alerting

- Prometheus scrape config (`infrastructure/monitoring/prometheus.yml`) scrapes `api:8000/api/v1/metrics`.
- Alert rules (`infrastructure/monitoring/alerts.yml`) cover `MenuItApiDown` and `MenuItHigh5xxRate`.
- Host health script (`infrastructure/scripts/health-check.sh`) checks Compose status and `/api/v1/health`, `/`, and admin `/` endpoints.
