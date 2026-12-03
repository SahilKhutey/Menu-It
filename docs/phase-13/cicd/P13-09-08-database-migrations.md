# P13-09-08 Database Migrations

- Active Alembic config: `apps/api/alembic.ini` (`script_location = alembic`, `prepend_sys_path = src`).
- Current verified head: `0020_phase12_analytics_admin_integrations (head)`.
- Migrations run as a single controlled one-off container command (`compose run --rm --no-deps api alembic upgrade head`) inside `infrastructure/scripts/deploy.sh` after `pre-deploy-backup.sh` succeeds.
- Expand-and-contract pattern is mandatory; `alembic downgrade` is never run automatically on rollback.
