# Devlog-033: Phase 04 — Restaurant Profile & Branding

**Date:** 2026-11-28  
**Milestone / Tag:** `Phase-04`  
**Status:** Implemented & Verified  

---

## Summary
- **Domain & Studio APIs (`P04-04`, `P04-05`, `P04-06`, `P04-09`, `P04-10`)**: Added `phase04_config.py` (`MenuAppearanceConfig`, `LocalizationConfig` with `ZoneInfo` & currency validation, `check_wcag_contrast`, and platform locale/currency/timezone registries) and `restaurant_studio.py` endpoints (`/restaurants/{id}/menu-appearance`, `/localization`, `/branding/validate`, `/branding/reset`, `/preview`, and `/platform/supported-*`) reusing FCD-15 `RestaurantBranding` without duplicating tables.
- **Settings Studio & Public Storefront (`P04-06`, `P04-09`, `P04-10`, `P04-11`)**: Added `LivePreviewPanel.tsx` (Desktop/Tablet/Mobile + Light/Dark theme switcher with scoped CSS variables), `settings/menu-appearance/page.tsx`, `settings/localization/page.tsx`, and the public storefront `apps/web/src/app/(public)/restaurants/[slug]/page.tsx` consuming published snapshots from `GET /api/v1/public/restaurants/{slug}`.
