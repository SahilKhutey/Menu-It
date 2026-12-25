# P04-00 — Phase 04 Foundation Audit & Readiness

**Phase:** Phase 04 — Restaurant Profile & Branding  
**Branch:** `develop` (`275b86f`)  
**Audit Date:** 2026-11-28  

---

## 1. Executive Summary

FCD-15 already implemented the core canonical backend models, domain resolvers, 23 configuration/publication API endpoints, and 8 frontend settings pages for Restaurant Profile, Branding, Weekly Hours, Schedule Exceptions, Service Modes, Operational Settings, Branch Overrides, and Immutable Publication Snapshots.

Phase 04 should **not** recreate any FCD-15 tables or services. Instead, Phase 04 should **complete the remaining gaps** around:
1. **Menu Appearance & Localization (`P04-06`, `P04-09`)**: Dedicated `menu-appearance` (layout template, columns, card style, image/price/dietary visibility) and `localization` (language, supported languages, locale, currency, timezone, direction) endpoints + supported-locales/currencies/timezones catalog endpoints, stored in FCD-15 configuration without duplicating tables.
2. **Live Draft Preview Endpoint (`P04-10`)**: `POST /api/v1/restaurants/{restaurant_id}/preview` + `GET /api/v1/restaurants/{restaurant_id}/preview/{preview_id}` returning an authenticated, short-lived, non-public draft preview snapshot.
3. **Media Library Integration (`P04-03`)**: Connect FCD-09 `files.py` (`POST /files/upload`, `GET /files`) to restaurant branding (`logo_asset_id`, `cover_asset_id`, `favicon_asset_id`) with tenant-scoped asset validation.
4. **Public Restaurant Profile & Menu Delivery UI (`P04-11`)**: Public route `/restaurants/[slug]` consuming `GET /api/v1/public/restaurants/{slug}` with restaurant-scoped theme CSS variables (`@menu-it/theme-engine`) and zero draft leakage.
5. **Settings Studio UX & Live Preview (`P04-10`, `P04-12`)**: Reusable `LivePreviewPanel` (Desktop/Tablet/Mobile + Light/Dark toggle) and `MenuAppearance` / `Localization` editors inside `apps/web/src/app/dashboard/restaurants/[restaurantId]/settings/`.
