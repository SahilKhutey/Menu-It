# Phase 06 Overview — Digital Menu & Publishing Engine

**Phase:** Phase 06 — Digital Menu & Publishing Engine (`P06-00` – `P06-15`)  
**Branch:** `develop` (`00dff31`)  
**Audit Date:** 2026-11-28  

---

## Locked Architectural Decisions (Section 29)

1. **Public URL Strategy**: Platform-managed public routes use `/restaurants/[slug]` (already live in Next.js `(public)` route group) paired with a short canonical redirect/entry route `/r/{restaurant_slug}` (and optional `/r/{restaurant_slug}/b/{branch_slug}` for branch-scoped QR codes) backed by `GET /api/v1/public/restaurants/{slug}` and `GET /api/v1/public/restaurants/{slug}/menus`. Custom domains resolve via host-header / `X-Forwarded-Host` lookup on verified `custom_domains` records.
2. **Publication Data Source**: Phase 06 consumes **only** immutable published snapshots:
   - Phase 04 `RestaurantPublication.published_snapshot` + `RestaurantConfigurationRevision` (for restaurant identity, branding, theme, operating hours, localization, and `MenuAppearanceConfig`).
   - Phase 05 `Menu.published_version_id` -> `MenuVersion.snapshot_json` + `content_hash` (for categories, products, variants, add-on groups, pricing, dietary labels, and schedules).
   - Phase 06 adds **publishing channels, template selection, QR codes, custom domain mappings, and view/engagement analytics** without duplicating menu content or configuration tables.
3. **QR Generation Strategy**: Server-side deterministic SVG QR generation (and PNG/SVG export) stored via FCD-09 `FileStorageService` or streamed with strong cache headers (`Cache-Control: public, max-age=86400`), encoding canonical `/r/{restaurant_slug}` or `/r/{restaurant_slug}?branch={branch_slug}&table={table_code}` URLs.
4. **Template Rendering Architecture**: Declarative layout/template registry (`classic`, `modern`, `bistro`, `grid`, `minimal`) consumed by the Next.js App Router storefront (`apps/web/src/app/(public)/restaurants/[slug]/page.tsx`) using `@menu-it/theme-engine` CSS variables and `@menu-it/ui` primitives. No runtime eval or unsanitized HTML injection.
5. **Custom Domain Support**: Verified TXT-record DNS ownership (`_menu-it-verify.{domain}`) with state machine (`pending_verification` → `verified` → `active` | `failed` | `disabled`), public host resolution endpoint, and SSR/middleware rewrite support.
6. **Public Caching Strategy**: Uses FCD-10 `CacheService` + `public_key(resource, identifier)` (`menu-it:v1:public:restaurant:{slug}`, `menu-it:v1:public:menus:{slug}`) with explicit invalidation on `restaurant.profile.published`, `restaurant.profile.unpublished`, `menu.version.published`, and menu rollback events.
7. **Analytics Privacy Model**: Privacy-first, cookie-free engagement tracking (`menu_view`, `category_view`, `item_view`, `search_query`, `qr_scan`) with daily aggregated counters and anonymized session/referrer metadata (no PII, no IP address storage).
8. **SEO Strategy**: Dynamic Next.js `generateMetadata` (OpenGraph, Twitter cards, canonical URLs, `noindex` when unpublished), JSON-LD `Restaurant` / `Menu` structured data, and dynamic `/sitemap.xml` + `/robots.txt` excluding unpublished/draft restaurants.
