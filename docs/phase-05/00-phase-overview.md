# Phase 05 Overview — Menu Management System

**Phase:** Phase 05 — Menu Management System (`P05-00` – `P05-17`)  
**Branch:** `develop` (`843f4ec`)  
**Audit Date:** 2026-11-28  

---

## Locked Architectural Decisions (Section 32)
1. **Product Ownership**: Products are restaurant-owned (`organization_id`, `restaurant_id`) and belong to a `MenuCategory` within a `Menu` (simpler, strongly scoped hierarchy with composite tenant FKs).
2. **Branch-Specific Menus**: Menus are restaurant-owned; branch availability/price overrides are modeled separately without duplicating menu content per branch.
3. **Pricing Model**: All monetary values use integer minor units (`base_price_minor: int`, `price_adjustment_minor: int`) + ISO 4217 `currency_code` (never floating-point), with explicit `price_display_mode` (`tax_inclusive` | `tax_exclusive`) preserved in published snapshots.
4. **Availability Model**: Combines lifecycle `status`, `manual_availability` (`available` | `unavailable` | `sold_out` | `paused`), `stock_mode` (`untracked` | `tracked`), optional `stock_quantity`, and menu schedule evaluation.
5. **Publication Boundary**: `menu_versions` stores immutable JSON snapshots (`snapshot_json` + `content_hash`) per menu, while `menus.published_version_id` points to the active published version; public endpoints read only published snapshots and never expose draft rows.
