# P04-00 — Public Menu & Publication Baseline

- **Draft vs. Published Separation**: FCD-15 `RestaurantPublicationService.publish()` creates an immutable `RestaurantConfigurationRevision` snapshot and updates `RestaurantPublication.active_revision_number` & `public_slug`.
- **Public Endpoint**: `GET /api/v1/public/restaurants/{slug}` reads only published, active snapshots—never draft tables.
- **Phase 04 Frontend Delivery**: `apps/web/src/app/(public)/restaurants/[slug]/page.tsx` will fetch `GET /api/v1/public/restaurants/{slug}`, apply validated restaurant brand/theme CSS variables in a scoped container, and render public profile, hours, services, and localization cleanly.
