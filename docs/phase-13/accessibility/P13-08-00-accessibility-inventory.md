# P13-08-00 Accessibility Inventory

## Scope Audited
- `apps/web/src` (public storefront, auth, customer account, restaurant dashboard, kitchen display)
- `apps/admin/src` (platform administration shell)
- `packages/ui/src` (shared design system components and layouts)
- `packages/design-tokens/src` (CSS custom properties and base accessibility rules)

## Baseline Scan Summary (`176` frontend files)
- **Interactive elements**: Only 1 `<div onClick>` found (`apps/web/src/components/shell/MobileNavDrawer.tsx`), already marked `role="presentation"` as a modal backdrop.
- **Images**: 1 `<img>` element in `packages/ui/src/components/avatar/avatar.tsx`.
- **Landmarks & Skip Links**: `AppShell`, `MainContent`, and `PublicLayout` already provide `<a href="#main-content" className="skip-to-content">` and `<main id="main-content" tabIndex={-1}>`.

## Gaps Identified & Remediated
1. **`packages/ui` Dialog (`dialog.tsx`)**: Closed on Escape and locked body scroll, but lacked `Tab`/`Shift+Tab` focus trapping and focus restoration to the trigger element on close. Fixed using `getFocusableElements` and `trapTabKey`.
2. **Missing shared utilities**: Added `VisuallyHidden`, `SkipLink`, `ErrorSummary`, `LiveRegion`, `accessibility.css`, `focus.ts`, `contrast.ts`, and `announcements.ts` to `packages/ui`.
3. **Admin shell (`apps/admin/src/app/page.tsx`)**: Missing `SkipLink` and `#main-content` target on `<main>`. Added both.
4. **Customer Storefront (`PublicStorefrontClient.tsx`)**:
   - Added `Escape` key handler for product customization and cart dialogs.
   - Added `aria-modal="true"` to the cart drawer dialog.
   - Added explicit `aria-label` on item removal buttons and `<label htmlFor="takeaway-customer-name">` on the takeaway customer name input.
   - Added `<LiveRegion>` with `formatCartAnnouncement` for cart add/remove announcements.
5. **Automated Regression**: Installed `@axe-core/playwright` (`^4.14.1`) and added `tests/e2e/accessibility/accessibility.spec.ts` + CI step in `.github/workflows/e2e.yml`.
