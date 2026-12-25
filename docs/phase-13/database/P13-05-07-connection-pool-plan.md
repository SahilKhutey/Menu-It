# P13-05-07 — Connection Pool & PostgreSQL Plan

- **API Pool**: Driven by `settings.database_pool_size` and `settings.database_max_overflow` with `pool_pre_ping=True` in `apps/api/src/menu_it/database/engine.py`.
- **Session Lifecycle**: One request-scoped `AsyncSession` per HTTP request via `get_db_session()`, explicitly closed on request exit; services own transaction boundaries.
- **Staging Tuning Targets**: Enable `pg_stat_statements`, verify `statement_timeout` & `idle_in_transaction_session_timeout`, and size `max_connections` across API pods + background workers + migration runner.
