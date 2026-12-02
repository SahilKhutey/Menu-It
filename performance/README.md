# Menu-It Performance Testing (`P13-04`)

Use Grafana `k6` against an **isolated staging or local environment** (never production).

## Structure

- `config/test-profile.json` — Provisional SLOs and VU stages (`normal`, `peak`, `stress`, `spike`).
- `scripts/public-menu.js` — Public storefront read baseline (`/api/v1/public/storefront/{slug}`).
- `scripts/customer-order.js` — Authenticated cart & idempotent order flow (`/api/v1/ordering/*`).
- `scripts/mixed-workload.js` — Tagged multi-scenario workload (storefront, analytics, kitchen).
- `reports/` — Output directory for k6 JSON/HTML summaries (gitignored except `.gitkeep`).

## Example Run

```powershell
k6 run --env BASE_URL=http://127.0.0.1:8000 --env TEST_RESTAURANT_SLUG=demo-bistro .\performance\scripts\public-menu.js
```
