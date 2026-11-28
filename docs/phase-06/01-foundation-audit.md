# P06-00 Foundation and Architecture Audit

**Date:** 2026-11-28  
**Repository:** `c:\Users\ASUS\Documents\Menu-it` (`develop` @ `00dff31`)

---

## 1. Existing Foundation Inventory

### 1.1 Phase 04 — Restaurant Profile, Branding & Configuration Publication
- **Models** (`apps/api/src/menu_it/database/models/restaurant_configuration.py`):
  - `RestaurantPublication`: stores `organization_id`, `restaurant_id`, unique `public_slug`, `status` (`draft` | `published` | `unpublished`), `published_revision`, `published_snapshot` (JSON/JSONB), `published_at`, `published_by`.
  - `RestaurantConfigurationRevision`: immutable revision history per `(organization_id, restaurant_id, revision_number)`.
  - `RestaurantBranding`, `RestaurantWeeklyHour`, `RestaurantScheduleException`, `RestaurantServiceConfiguration`, `RestaurantOperationalSetting`, `BranchConfiguration`, `BranchWeeklyHour`, `BranchServiceConfiguration`.
- **Services**:
  - `RestaurantPublicationService` (`apps/api/src/menu_it/services/restaurant_publication.py`): implements `publish()`, `unpublish()`, `restore_revision()`, `list_publications()`, `get_public_profile_by_slug()`. Emits `EventOutboxModel` (`restaurant.profile.published`, `restaurant.profile.unpublished`) and `OrganizationAuditEvent`, and invalidates `CacheService` org resource `restaurant_config`.
  - `RestaurantConfigurationService` + `phase04_config.py`: `MenuAppearanceConfig` (template, layout, card style, image visibility, font scale) and `LocalizationConfig`.
- **API Endpoints** (`apps/api/src/menu_it/api/v1/endpoints/restaurant_configuration.py` & `restaurant_studio.py`):
  - `POST /api/v1/restaurants/{restaurant_id}/publish`
  - `POST /api/v1/restaurants/{restaurant_id}/unpublish`
  - `GET /api/v1/restaurants/{restaurant_id}/publications`
  - `POST /api/v1/restaurants/{restaurant_id}/publications/{revision_number}/restore`
  - `GET /api/v1/public/restaurants/{slug}`

### 1.2 Phase 05 — Menu Management & Immutable Menu Versions
- **Models** (`apps/api/src/menu_it/database/models/menu.py`):
  - `Menu` (`published_version_id`, `status`, `is_active`, `version`, `display_order`)
  - `MenuVersion` (`organization_id`, `restaurant_id`, `menu_id`, `version_number`, `status`, `snapshot_json`, `content_hash`, `published_by`, `published_at`)
  - `MenuCategory`, `MenuItem`, `MenuItemVariant`, `MenuItemAddOnGroup`, `MenuItemAddOnOption`, `MenuSchedule`, `DietaryTag`, `BranchMenuOverride`.
- **Services** (`apps/api/src/menu_it/services/menu_management.py`):
  - `publish_menu()`: builds deterministic snapshot, computes SHA-256 `content_hash`, writes immutable `MenuVersion`, updates `menu.published_version_id`, emits `menu.version.published` outbox event.
  - `rollback_menu()`: creates new `MenuVersion` from historical snapshot and advances `published_version_id`.
  - `get_public_menus_by_restaurant_slug()`: resolves active `Restaurant` by slug and returns published `MenuVersion.snapshot_json` payloads.
- **API Endpoints** (`apps/api/src/menu_it/api/v1/endpoints/menus.py`):
  - `GET /api/v1/public/restaurants/{restaurant_slug}/menus`

### 1.3 FCD-09 & FCD-10 Shared Infrastructure
- **Cache** (`apps/api/src/menu_it/platform/cache/`):
  - `CacheService` (`get_json`, `set_json`, `delete`, `delete_pattern`, `invalidate_organization_resource`).
  - `keys.py`: `organization_key(org_id, resource, id)` and `public_key(resource, id)` (`menu-it:v1:public:{resource}:{identifier}`).
- **Storage** (`apps/api/src/menu_it/core/config.py`):
  - `FileStorageService` (`local` | `s3`), `file_storage_root = "./storage"`.
- **Events & Outbox**: `OutboxEventPublisher` + `EventOutboxModel`.
- **Dependencies** (`apps/api/pyproject.toml`, `apps/web/package.json`):
  - `qrcode` is **not** currently in `apps/api/pyproject.toml` (can either generate standards-compliant SVG QR matrices directly or add `qrcode` package; pure-Python or `qrcode` SVG avoids native C/Pillow build issues on Windows).

### 1.4 Existing Public Frontend Routes (`apps/web/src/app/(public)/`)
- `apps/web/src/app/(public)/restaurants/page.tsx`
- `apps/web/src/app/(public)/restaurants/[slug]/page.tsx` — Server Component consuming `/public/restaurants/{slug}` and `/public/restaurants/{slug}/menus` with `PublicLayout` and `.restaurant-theme` CSS tokens.
- `apps/web/src/app/(public)/about/page.tsx`

---

## 2. Identified Gaps for Phase 06 (`P06-01` – `P06-15`)

1. **Unified Public Storefront Payload & Public Cache Wiring**: `get_public_profile_by_slug` and `get_public_menus_by_restaurant_slug` currently query DB directly without `public_key` Redis/in-memory caching or combined ETag/versioned cache invalidation.
2. **Branch-Scoped Public Resolution**: No public branch selector / branch override resolution endpoint (hours, service availability, branch-specific item availability/price overrides) on public URLs.
3. **Publishing Control Center**: No unified restaurant-level publishing status API/UI showing readiness checks (profile published? at least one menu published? branding valid?), channel toggles, and combined publish/unpublish/preview flows.
4. **QR Code Management (`P06-04`)**: No `qr_codes` model, QR code CRUD/generation service (restaurant-level, branch-level, table-level), or `/settings/qr-codes` studio UI.
5. **Custom Domain Management (`P06-06`)**: No `custom_domains` model, DNS TXT verification token workflow, or host-based public lookup endpoint.
6. **Public Menu Templates, Interactive Search/Filtering & Multilingual Display (`P06-02`, `P06-03`, `P06-08`)**: `/restaurants/[slug]` renders a basic server list without template switching (`classic` / `modern` / `grid` / `bistro`), client-side search, dietary/allergen filtering, item detail modal (variants + add-ons), or language/currency formatting controls.
7. **Public SEO, Metadata, Sitemap & Structured Data (`P06-09`)**: No `generateMetadata`, JSON-LD `Restaurant`/`Menu` schema, or dynamic `sitemap.xml` / `robots.txt`.
8. **Menu Engagement Analytics (`P06-10`)**: No privacy-safe public event ingestion endpoint (`POST /api/v1/public/restaurants/{slug}/events`) or aggregated analytics dashboard/API (`GET /api/v1/restaurants/{id}/analytics/summary`).
9. **Short Canonical Entry Route (`/r/[slug]`)**: Needed to match QR code canonical URLs cleanly with `/restaurants/[slug]`.
