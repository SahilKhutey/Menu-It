# Phase 13 — Production Risk Register (`P13-00`)

| ID | Risk | Severity | Current State | Mitigation / Release Gate |
| :--- | :--- | :--- | :--- | :--- |
| **R-01** | Pre-existing `ruff check` errors (`44` findings including `F811` duplicate route handlers in `identity.py`) | **High** | Observed in P13-00 | Fix duplicate endpoints & lint errors before Gate G2. |
| **R-02** | Phase 11 & Phase 12 implementation not yet built (`customers` and `analytics` pages are placeholders) | **High** | Observed in P13-00 | Implement Phases 11 & 12 or scope pilot launch explicitly via feature flags. |
| **R-03** | Windows/SQLite test harness skips `test_rbac_service.py` (hangs on `:memory:` aiosqlite) | **Medium** | Observed in prior sessions | Run full suite against PostgreSQL in CI (`database-tests.yml`) and verify before Gate G1/G2. |
| **R-04** | Backup & restore not yet exercised on target PostgreSQL instance | **Critical** | `NOT VERIFIED` | Execute `pg_dump` + `pg_restore` drill with RPO/RTO timing before Gate G7. |
| **R-05** | Load, stress, and security scans (`k6`, `pip-audit`, `bandit`, `gitleaks`) not yet executed | **High** | `NOT VERIFIED` | Run security & performance baselines in `P13-03` / `P13-04` before Gate G3/G4. |
