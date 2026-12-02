# P13-04-00 — Performance Strategy & Provisional SLOs

- **Primary Load Tool**: Grafana `k6` (`performance/scripts/*`, `performance/config/test-profile.json`).
- **Provisional Latency Targets (Staging)**:
  - Published storefront read (`/api/v1/public/storefront/{slug}`): `p95 <= 500 ms`
  - Restaurant configuration read: `p95 <= 500 ms`
  - Authenticated dashboard read: `p95 <= 700 ms`
  - Cart creation/validation (`/api/v1/carts`): `p95 <= 800 ms`
  - Order creation: `p95 <= 1,000 ms`
  - Kitchen status update: `p95 <= 500 ms`
  - Analytics query (`/api/v1/restaurant/analytics/overview`): `p95 <= 2,000 ms`
- **Reliability & Financial Invariants**:
  - Normal-load HTTP error rate `< 1%`; zero duplicate orders or ledger entries under retry concurrency; zero cross-tenant leakage.
