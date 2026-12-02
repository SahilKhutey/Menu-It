# P13-00-08 — Target Runtime Architecture

```text
Internet / TLS (Nginx reverse_proxy)
 ├── apps/web   (Next.js 14: Public Storefront /r/[slug], Merchant Dashboard /analytics, /customers, /kitchen, /orders)
 ├── apps/admin (Next.js 14: Platform Control Center)
 └── apps/api   (FastAPI: /api/v1/*, SQLAlchemy Async, Alembic 0001..0020)
      ├── PostgreSQL 17 (Authoritative transactional + analytics projections)
      ├── Redis 7 (Optional cache / rate-limit / job broker)
      └── Private Object Storage (Uploads & Expiring Report Exports)
```
