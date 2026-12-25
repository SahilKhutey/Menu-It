# P04-00 — FCD-15 Implementation Mapping

| Phase 04 Work Package | Existing FCD-15 / FCD-09 Asset | Remaining Phase 04 Gap |
|---|---|---|
| **P04-01 Restaurant Profile** | `RestaurantProfileRecord` (`restaurant_profiles`), `GET/PATCH /restaurants/{id}/profile`, `settings/profile/page.tsx` | Add `POST /restaurants/{id}/profile/validate` |
| **P04-02 Business Information** | `address_line_1..2`, `address_locality`, `address_admin_area`, `address_postal_code`, `country_code` in `RestaurantProfileRecord` + `Branch` | Expose coordinate/address validation & branch override helpers |
| **P04-03 Media Management** | FCD-09 `FileModel` & `endpoints/files.py` (`POST /files/upload`, `GET /files`, `DELETE /files/{id}`) | Add restaurant-scoped media helper & branding asset attachment UI |
| **P04-04 / P04-05 Brand & Theme** | `RestaurantBranding` (`restaurant_branding`), `HexColor`, `GET/PUT /restaurants/{id}/branding`, `@menu-it/theme-engine`, `settings/branding/page.tsx` | Add contrast validation & `POST /branding/reset` / `/validate` |
| **P04-06 Menu Appearance** | Not yet exposed as dedicated schema/endpoint | Add `MenuAppearanceConfig` stored in `RestaurantBranding.theme_settings["menu_appearance"]` + `GET/PUT/PATCH /restaurants/{id}/menu-appearance` + UI |
| **P04-07 Operating Hours** | `RestaurantWeeklyHour`, `RestaurantScheduleException`, `BranchWeeklyHour`, `schedule.py`, `settings/hours/page.tsx` | Already implemented; verify & test |
| **P04-08 Service Configuration** | `RestaurantServiceConfiguration`, `BranchServiceConfiguration`, `settings/services/page.tsx` | Already implemented; verify & test |
| **P04-09 Localization** | `RestaurantOperationalSetting` + `Organization` (`currency_code`, `timezone`) | Add `GET/PUT/PATCH /restaurants/{id}/localization` + `/platform/supported-locales`, `/supported-currencies`, `/supported-timezones` + UI |
| **P04-10 Live Preview** | Draft configuration in `RestaurantConfigurationService` | Add `POST /restaurants/{id}/preview` + `LivePreviewPanel` UI |
| **P04-11 Publication & Public Delivery** | `RestaurantPublication`, `RestaurantConfigurationRevision`, `/publish`, `/unpublish`, `/publications`, `/restore`, `GET /public/restaurants/{slug}`, `settings/public-profile/page.tsx` | Add public storefront page `/restaurants/[slug]` in `apps/web` |
