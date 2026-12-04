# P13-12-13 Rollback & Incident Runbook

- **Application Rollback**: Execute `infrastructure/scripts/rollback.sh` on the target host to restore `previous-release` images and re-run `smoke.sh`.
- **Database Safety**: Application rollback never runs `alembic downgrade` automatically; schema-incompatible incidents use `restore-postgres.sh` / isolated recovery (`P13-11`).
- **Incident Response**: Follow `docs/phase-13/disaster-recovery/incident-response-runbook.md`.
