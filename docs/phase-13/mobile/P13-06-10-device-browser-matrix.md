# P13-06-10 — Device & Browser Compatibility Matrix

- **Playwright Projects (`playwright.config.ts`)**: `chromium` (`Desktop Chrome`), `mobile-chrome` (`Pixel 7`), `mobile-safari` (`iPhone 14`), `tablet` (`iPad (gen 7)`).
- **Automated Mobile Spec**: `tests/e2e/mobile/responsive-overflow.spec.ts` (`360x800` overflow checks across `/`, `/login`, `/account`, `/analytics`, `/customers`, `/platform-admin`).
- **Real-Device Matrix Pending**: Physical Android Chrome/Firefox and iOS Safari verification on staging URLs.
