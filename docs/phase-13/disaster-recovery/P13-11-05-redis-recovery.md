# P13-11-05 Redis Recovery

- PostgreSQL is the authoritative business state; Redis is never the sole source of truth for orders or payments.
- Cache entries and rate-limit counters rebuild automatically.
- Outbox/background jobs reconcile from durable PostgreSQL records (`EventOutboxModel`) with idempotent consumers (`WorkerSettings`).
- Never restore an old Redis AOF snapshot over a newer PostgreSQL database.
