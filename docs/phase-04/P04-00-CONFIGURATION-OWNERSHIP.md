# P04-00 — Configuration Ownership Matrix

1. **Platform Defaults**: Supported fonts (`Inter`, `Lora`, `Poppins`, `Roboto`, `Playfair Display`), supported locales (`en-IN`, `hi-IN`, `en-US`, `en-GB`, `ar-AE`), supported currencies (`INR`, `USD`, `EUR`, `GBP`, `AED`), supported timezones (IANA).
2. **Organization Defaults**: `Organization` (`currency_code`, `timezone`, `country_code`) & `OrganizationSettings` (`settings_payload`).
3. **Restaurant Configuration**: `RestaurantProfileRecord`, `RestaurantBranding` (including `theme_settings` for theme mode & `menu_appearance`), `RestaurantWeeklyHour`, `RestaurantScheduleException`, `RestaurantServiceConfiguration`, `RestaurantOperationalSetting`.
4. **Branch Overrides**: `BranchConfiguration`, `BranchWeeklyHour`, `BranchServiceConfiguration` — resolved via `build_effective_configuration` where `None` means inherit and explicit `False` means disable.
