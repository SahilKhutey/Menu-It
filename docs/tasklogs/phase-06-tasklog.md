# Phase 06 Task Log — Digital Menu & Publishing Engine

| ID | Task | Status | Notes |
| --- | --- | --- | --- |
| P06-00 | Foundation & Architecture Audit | Done | Audited Phase 04/05/FCD-10; locked Section 29 decisions in `docs/phase-06/` |
| P06-01 | Public Storefront Resolver & Cache | Done | Unified `GET /public/storefront/{slug}` with `public_key` caching & invalidation |
| P06-02 | Public Templates & Layout Engine | Done | `PublicStorefrontClient` supporting `classic`, `modern`, `grid`, `bistro`, `minimal` |
| P06-03 | Search, Filtering & Item Modal | Done | Live search, dietary & availability filters, variant/add-on detail modal |
| P06-04 | QR Code Generation & Studio | Done | `restaurant_qr_codes`, SVG generation via `qrcode`, `/publishing/qr-codes` |
| P06-05 | Publishing Control Center | Done | Readiness checklist, publish/unpublish controls, `/publishing` |
| P06-06 | Custom Domains & Verification | Done | `restaurant_custom_domains`, DNS TXT token verification & public host lookup |
| P06-07 | Short URL Entry Route | Done | `/r/[slug]` canonical entry with QR scan tracking & branch/table forwarding |
| P06-08 | Branch Override & Localization | Done | Branch selector + `Intl.NumberFormat` currency/locale formatting |
| P06-09 | SEO, Metadata, Sitemap & Robots | Done | `generateMetadata`, `schema.org/Restaurant` JSON-LD, `sitemap.ts`, `robots.ts` |
| P06-10 | Privacy-Safe Analytics | Done | `menu_analytics_daily`, `POST /public/restaurants/{slug}/events`, summary API |
| P06-11 | Verification & Documentation | Done | Backend pytest + ruff + frontend typecheck/lint/vitest + docs |
