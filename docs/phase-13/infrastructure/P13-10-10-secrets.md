# P13-10-10 Secrets & Environment Management

- Template provided in `infrastructure/compose/.env.production.example`.
- Secrets (`POSTGRES_PASSWORD`, `DATABASE_URL`, `AUTH_SECRET_KEY`) reside only in `/opt/menu-it/.env.production` (`chmod 600`) and GitHub Environment secrets (`staging`, `production`).
- Never placed in Docker image layers, `NEXT_PUBLIC_*` build vars, Git history, or logs.
