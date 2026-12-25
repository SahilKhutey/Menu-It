# Devlog-034: Phase 05 — Menu Management System

**Date:** 2026-11-28  
**Milestone / Tag:** `Phase-05`  
**Status:** Implemented & Verified  

---

## Summary
- **Domain & Database (`0013_phase05_menus`)**: Added `domain/menu_management/rules.py` (integer minor-unit pricing, variant/add-on selection validation, category cycle detection, timezone-aware overnight/exception schedule evaluation, availability resolution, and CSV formula sanitization) and 12 tenant-scoped ORM models (`menus`, `menu_categories`, `menu_products`, `menu_product_media`, `product_variant_groups`, `product_variant_options`, `product_addon_groups`, `product_addon_options`, `menu_schedule_periods`, `menu_schedule_exceptions`, `menu_versions`, `menu_import_jobs`) protected by composite tenant FKs and PostgreSQL `FORCE ROW LEVEL SECURITY`.
- **Service & API (`services/menu_management.py`, `endpoints/menus.py`)**: Implemented full menu, category, product, variant, add-on, availability, duplication, immutable version snapshot + SHA-256 hash + outbox publication, rollback, draft preview, CSV import/export, and public read-only `/public/restaurants/{slug}/menus` endpoints.
- **Menu Studio & Public Menu (`apps/web`)**: Added `menu-api.ts`, `/menus` Menu Studio, `/menus/[menuId]` Menu Editor, and connected `(public)/restaurants/[slug]/page.tsx` to render published menu snapshots.
