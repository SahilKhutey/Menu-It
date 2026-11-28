# Phase 13 — Performance Baseline & Capacity Plan (`P13-04` / `P13-05`)

- **Load Test Script**: `tests/load/public-menu.js` (`k6`, stages 10 -> 50 -> 100 VUs, threshold `http_req_failed < 1%`, `p(95) < 500ms`).
- **Staging SLO Targets**: Public Menu P95 <= 500ms, Restaurant Analytics P95 <= 700ms, Branch Compare / Super-Admin Overview P95 <= 1s.
- **Database Optimization**: Composite tenant/date/status indexes on `orders`, `fact_sales`, `fact_orders`, `kitchen_tickets`, `webhook_deliveries`, and minor-unit `BigInteger` monetary columns grouped by `currency_code`.
