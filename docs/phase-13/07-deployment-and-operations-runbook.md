# Phase 13 — Deployment, Backup, Monitoring, UAT, Release & Rollback Runbooks (`P13-09` – `P13-15`)

## 1. Deployment Topology (`P13-10`)
- Separated environments: Local Dev, CI (`.github/workflows/*`), Staging, Production.
- Initial topology: Next.js frontend (`apps/web`), FastAPI backend (`apps/api`), background worker (`internal_jobs` / FCD-10 outbox), PostgreSQL primary + WAL/off-site backups, private object storage, HTTPS reverse proxy.

## 2. Backup & Disaster Recovery (`P13-11`)
- Daily logical `pg_dump --format=custom` + WAL archiving; retention: 14d daily, 8w weekly, 6–12m monthly.
- Target RPO: 15 min (with WAL archiving) / 24h (daily dump only); Target RTO: 4h.
- Restore verification: restore to isolated recovery DB (`pg_restore --clean --if-exists`) and run health/smoke checks before marking Gate G7 `PASSED`.

## 3. Monitoring & Alerting (`P13-12`)
- Probes: `/health`, `/health/live`, `/health/ready`, `/health/platform`, `/health/dependencies`, `/metrics`.
- Alerts: API 5xx rate, P95 latency, DB connection exhaustion, FCD-10 outbox/DLQ backlog, webhook retry exhaustion, backup job failure.

## 4. Rollback Runbook (`P13-15`)
- **Application Rollback**: Halt rollout -> re-deploy previous known-good immutable container/build digest -> verify `/health/ready` and smoke tests.
- **Database**: Use expand-and-contract forward-compatible migrations (`0001`–`0020`); never auto-run destructive down-migrations in production.

## 5. Release Gates (`G0`–`G9`)
- Gate G0 (Audit) & G1/G2 (Integration & Functional QA): Verified via backend `pytest` + `ruff check` + frontend `typecheck`/`lint`/`prettier`/`vitest`/`next build`.
- Gates G3–G9 (Live k6 load, security scan, `pg_restore` drill, pilot UAT, production DNS/TLS) require staging/production environment execution before commercial cutover.
