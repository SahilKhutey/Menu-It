# P13-06-00 — Mobile Compatibility Audit

- **Audited Applications**: `apps/web` (Next.js 15.5.29, 39 routes) and `apps/admin` (Next.js 15.5.29, 7 routes), sharing `@menu-it/ui` & `@menu-it/design-tokens`.
- **Existing Responsive Strengths**:
  - `apps/web/src/app/globals.css` already enforces `html { min-width: 320px; scroll-behavior: smooth; }`, safe-area insets (`env(safe-area-inset-*)`) on `.app-header`, and `44px` minimum button heights on `.header-action, .primary-button`.
- **Remediated Gaps**:
  - Added `min-width: 320px`, `max-width: 100%` media rules, safe-area sticky action bar utility (`.mobile-bottom-action`), horizontal scroll container utility (`.mobile-scroll-region`), and `@media (prefers-reduced-motion: reduce)` across `apps/web` & `apps/admin`.
  - Extended `playwright.config.ts` with `mobile-chrome` (`Pixel 7`), `mobile-safari` (`iPhone 14`), and `tablet` (`iPad (gen 7)`) projects plus `tests/e2e/mobile/responsive-overflow.spec.ts`.
