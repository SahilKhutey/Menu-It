# P13-04-12 — Performance Sign-Off & Bottleneck Register

**Infrastructure Status:** Ready (`performance/` scripts, `config/test-profile.json`, `.github/workflows/p13-performance.yml`).  
**Execution Status:** `NOT VERIFIED` locally (`k6` CLI and live staging PostgreSQL/Redis environment are not present on this Windows machine).

## Provisional Bottleneck Register

| ID | Bottleneck Target | Severity | Evidence | Resolution Status |
| :--- | :--- | :--- | :--- | :--- |
| `PERF-001` | Public storefront read latency | TBD | Pending `k6` staging run (`public-menu.js`) | `NOT VERIFIED` |
| `PERF-002` | DB connection pool & `pg_stat_statements` | TBD | Pending staging PostgreSQL profiling | `NOT VERIFIED` |
| `PERF-003` | Versioned Redis cache invalidation | TBD | Pending staging Redis test | `NOT VERIFIED` |
| `PERF-004` | Frontend Lighthouse Core Web Vitals | TBD | Next.js `15.5.29` build passes (`102 kB` shared JS); live Lighthouse pending | `PARTIAL` |

**Release Decision:** Performance sign-off remains `NO-GO` until `k6` baseline/stress/soak runs and `pg_stat_statements` profiling complete on staging.
