# P13-04-01 — Workload Model

| Workload Group | Target Routes | Frequency | Script |
| :--- | :--- | :--- | :--- |
| Public Storefront Browsing | `GET /api/v1/public/storefront/{slug}` | High | `performance/scripts/public-menu.js` |
| Cart & Order Flow | `POST /api/v1/carts` | Medium | `performance/scripts/customer-order.js` |
| Mixed Storefront + BI | Storefront + `GET /api/v1/restaurant/analytics/overview` | Mixed | `performance/scripts/mixed-workload.js` |

Safety: All scripts require explicit `BASE_URL` and test tenant identifiers, and must never target live production tenants or payment capture.
