# P05-00 — Existing Model Mapping

| Phase 05 Concept | Existing Table / Model | Phase 05 Action |
|---|---|---|
| Restaurant & Brand | `restaurants`, `restaurant_profiles`, `restaurant_branding` | Reuse; never duplicate |
| Media Assets | `files` (`FileModel`) | Reuse via `media_asset_id` FK |
| Menus, Categories, Products, Variants, Add-ons, Dietary/Allergens, Schedules, Versions, Import/Export | None in `menu_it` | Create in Alembic migration `0013_phase05_menu_management.py` with composite tenant FKs & RLS |
| Frontend Shell & Studio | `apps/web/src/app/(dashboard)/menus/page.tsx` (placeholder) | Replace placeholder with full Menu Studio + nested editor routes |
