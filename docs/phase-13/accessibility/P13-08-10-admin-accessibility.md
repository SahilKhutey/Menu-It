# P13-08-10 Admin Accessibility

- **Platform Admin (`apps/admin/src/app/page.tsx`)**:
  - Added `<SkipLink />` and `<main id="main-content" tabIndex={-1}>`.
  - Status badges pair color with explicit text labels (`DEVELOPMENT`, `Operational`, `Active`).
- **Restaurant Management (`apps/web/src/app/(dashboard)/`)**:
  - Uses `AppShell` with skip link, labelled navigation, `PageContainer` `<h1>` headings, `@menu-it/ui` `Select`/`Input`/`Button`/`Table`/`Dialog`, and text-labelled `Badge` statuses.
