# Phase 06 Publication Integration Architecture

**Target:** `P06-01` – `P06-15`  
**Principle:** Zero duplicate menu or branding databases; Phase 06 orchestrates, caches, distributes, and renders Phase 04 + Phase 05 immutable snapshots.

---

## 1. Authoritative Data Flow

```text
[Phase 04 Draft Config] ──publish──▶ RestaurantPublication (published_snapshot)
                                              │
[Phase 05 Draft Menu]   ──publish──▶ MenuVersion (snapshot_json + content_hash)
                                              │
                                              ▼
                     Phase 06 Public Storefront Resolver
               (public_key cache + branch override resolution)
                                              │
          ┌───────────────────┬───────────────┴───────────────┐
          ▼                   ▼                               ▼
  /restaurants/[slug]    /r/[slug] (QR)             Custom Domain Host
   (SSR + Templates)    (Canonical Entry)        (Verified Domain Routing)
```

---

## 2. Database Extensions (Migration `0014_phase06_publishing`)

All new tables live in `apps/api/src/menu_it/database/models/publishing.py` with composite `(organization_id, restaurant_id)` foreign keys and PostgreSQL `FORCE ROW LEVEL SECURITY`:

1. **`restaurant_qr_codes`**:
   - `id`, `organization_id`, `restaurant_id`, `branch_id` (nullable), `code` (unique short token/slug), `label`, `target_type` (`restaurant` | `branch` | `table`), `table_number` (nullable), `target_url`, `scan_count`, `is_active`, `created_by`, timestamps.
2. **`restaurant_custom_domains`**:
   - `id`, `organization_id`, `restaurant_id`, `domain` (unique lowercase), `verification_token`, `status` (`pending_verification` | `verified` | `active` | `failed` | `disabled`), `verified_at`, `last_checked_at`, `failure_reason`, `is_primary`, timestamps.
3. **`menu_analytics_daily`**:
   - `id`, `organization_id`, `restaurant_id`, `branch_id` (nullable), `menu_id` (nullable), `metric_date` (`DATE`), `event_type` (`menu_view` | `qr_scan` | `item_view` | `search_query`), `count` (`Integer`), `metadata_json` (top items/queries summary, no PII).
   - Unique index on `(restaurant_id, metric_date, event_type, branch_id, menu_id)` (or COALESCE/null-safe composite key) for atomic daily rollups.

---

## 3. Public Cache Keys & Invalidation Matrix

Using `menu_it.platform.cache.keys.public_key`:
- `menu-it:v1:public:storefront:{slug}` — combined published profile + published menus + branch summaries (TTL: `300s`).
- `menu-it:v1:public:domain:{domain}` — verified domain -> `public_slug` mapping (TTL: `600s`).
- `menu-it:v1:public:qr:{code}` — active QR code -> target redirect metadata (TTL: `600s`).

Invalidated immediately when:
- `RestaurantPublicationService.publish` / `unpublish` / `restore_revision` runs
- `MenuManagementService.publish_menu` / `rollback_menu` runs
- `PublishingService` updates QR codes or custom domains

---

## 4. Next.js Public Storefront & Studio Routes

- **Public Storefront**:
  - `apps/web/src/app/(public)/restaurants/[slug]/page.tsx` — Enhanced SSR + interactive template renderer (`classic`, `modern`, `grid`, `bistro`), search, dietary/allergen filters, variant/add-on detail drawer, branch switcher, QR/share sheet, JSON-LD + `generateMetadata`.
  - `apps/web/src/app/(public)/r/[slug]/page.tsx` — Canonical short URL entry (records `qr_scan` if `?qr=` present, resolves branch/table context, redirects or renders storefront).
  - `apps/web/src/app/sitemap.ts` & `apps/web/src/app/robots.ts` — Dynamic SEO sitemap & robots rules.
- **Dashboard Publishing Studio**:
  - `apps/web/src/app/(dashboard)/publishing/page.tsx` — Publishing Control Center (readiness checklist, live status, public URL, template preview, custom domain setup, analytics summary).
  - `apps/web/src/app/(dashboard)/publishing/qr-codes/page.tsx` — QR Code generator, table/branch QR manager, SVG/PNG download & print sheet.
