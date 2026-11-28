# Phase 06 Devlog — Digital Menu & Publishing Engine

**Date:** 2026-11-28  
**Author:** Antigravity Engineering  
**Branch:** `develop`

## Key Engineering Decisions
1. **Zero Duplication Over Phase 04 & 05**: Rather than duplicating menu or branding schemas, `PublishingService.get_public_storefront` composes Phase 04 `RestaurantPublication` snapshots, `MenuAppearanceConfig`, `LocalizationConfig`, active `Branch` overrides, and Phase 05 `MenuVersion` snapshots into a single cacheable public DTO.
2. **Tenant-Isolated Publishing Assets**: `restaurant_qr_codes`, `restaurant_custom_domains`, and `menu_analytics_daily` in migration `0014_phase06_publishing` use composite `(organization_id, restaurant_id)` foreign keys and PostgreSQL `FORCE ROW LEVEL SECURITY`.
3. **Deterministic SVG QR Codes**: Used `qrcode` (`SvgPathImage`) to render crisp, scalable, cacheable SVG QR codes on the backend without native image-library build dependencies on Windows.
4. **Privacy-First Analytics**: Public engagement events (`menu_view`, `qr_scan`, `item_view`, `search_query`) roll up into daily aggregate counters without storing IP addresses, cookies, or PII.
