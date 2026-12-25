# P13-08-12 Mobile and Reflow

- **Design Tokens (`packages/design-tokens/src/index.css`)**:
  - `min-width: 320px`, `text-size-adjust: 100%`, `--control-min-height: 44px`, `--control-min-width: 44px`.
  - `@media (prefers-reduced-motion: reduce)` disables non-essential animations and smooth scrolling.
- **Responsive & Safe Area (`apps/web/src/app/globals.css`, `apps/admin/src/app/globals.css`)**:
  - Reuses the P13-06 responsive breakpoints, `env(safe-area-inset-*)` padding, and `44px` minimum touch targets.
  - Automated mobile/tablet overflow checks live in `tests/e2e/mobile/responsive-overflow.spec.ts`.
