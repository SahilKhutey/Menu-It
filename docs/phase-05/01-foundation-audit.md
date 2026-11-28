# P05-00 — Foundation & Architecture Audit

## Existing Reusable Foundations
| Module | Existing Implementation (`apps/api/src/menu_it/`) | Phase 05 Reuse |
|---|---|---|
| **Tenancy & Ownership** | `Organization`, `Restaurant`, `Branch` (`0009_fcd14_org_branch`), `TenantContext` | Every menu table carries `organization_id`, `restaurant_id` with composite FK to `restaurants(organization_id, id)` and PostgreSQL `FORCE ROW LEVEL SECURITY`. |
| **Authorization** | `Permission` (`menu:read`, `menu:create`, `menu:update`, `menu:publish`), `RBACService`, `PermissionService` | Extend `Permission` enum with granular `menu:*` permissions while preserving existing tokens. |
| **Media Storage** | FCD-09 `FileModel` & `api/v1/endpoints/files.py` | `MenuProductMedia` references `files.id` (`media_asset_id`) within the same organization. |
| **Presentation & Localization** | FCD-15 + Phase 04 `MenuAppearanceConfig`, `LocalizationConfig`, `RestaurantPublicationService` | Public menu rendering combines restaurant branding/localization with published `MenuVersion` snapshots. |
| **Outbox & Audit** | FCD-10 `EventOutboxModel`, FCD-11 `SecurityAuditEventModel` | Menu publication emits `menu.version.published` via outbox. |

## Gap Summary
- No `menus`, `menu_categories`, `menu_products`, `product_media`, `product_variant_groups`, `product_variant_options`, `product_addon_groups`, `product_addon_options`, `menu_schedules`, `menu_versions`, or `menu_import_jobs` tables/APIs/UIs exist yet in `apps/api/src/menu_it/` or `apps/web/src/`.
