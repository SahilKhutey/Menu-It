# P13-05-11 — Database Regression Report

- **Observed Passing Suites (`develop`)**:
  - `apps/api/tests/unit/` (`78 passed` including unique constraints, idempotency keys, FK integrity, outbox persistence, and cross-phase transactions)
  - `apps/api/tests/security/` (`test_rls_isolation.py`, `test_api_tenant_security.py`, `test_tenant_isolation_assurance.py`)
  - `apps/api/tests/integration/` (`117 passed` including `test_migrations.py`, `test_models.py`, `test_repositories.py`, `test_transactions.py`, `test_persistence_and_outbox_integration.py`)
- **Pending Live PostgreSQL Benchmarks**: `pg_stat_statements` top-30 query export and `EXPLAIN (ANALYZE, BUFFERS)` query-plan baselines on staging PostgreSQL 16/17.
