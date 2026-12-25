# P13-07-00 — Cross-Browser Test Inventory

- **Framework**: `@playwright/test` `^1.65.1` configured via `playwright.config.ts` (`testDir: ./tests/e2e`), starting `apps/web` (`3000`) and `apps/admin` (`3001`).
- **Configured Projects**: `chromium`, `firefox`, `webkit`, `mobile-chrome` (`Pixel 7`), `mobile-safari` (`iPhone 14`), `tablet` (`iPad (gen 7)`).
- **Existing E2E Specs**:
  - `tests/e2e/customer/menu-order.spec.ts`
  - `tests/e2e/mobile/responsive-overflow.spec.ts`
  - `tests/e2e/compatibility/browser-smoke.spec.ts`
- **Print & Viewport Support**: `@media print` receipt rules and `100svh` / `env(safe-area-inset-*)` in `apps/web/src/app/globals.css`.
