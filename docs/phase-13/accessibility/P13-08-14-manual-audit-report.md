# P13-08-14 Accessibility Audit Report

## Build Information
- **Branch**: `develop`
- **Target Standard**: WCAG 2.2 Level AA
- **Date**: 2026-12-03
- **Web Build**: Verified via `pnpm --filter @menu-it/web build` (`Next.js 15.5.29`)
- **Admin Build**: Verified via `pnpm --filter @menu-it/admin build` (`Next.js 15.5.29`)

## Unit & Component Verification
- `@menu-it/ui` accessibility unit suite (`packages/ui/tests/accessibility.test.tsx`): verifies `SkipLink`, `VisuallyHidden`, `ErrorSummary`, `LiveRegion`, `Dialog` Escape/focus restoration, and `contrastRatio`/`meetsWcagAA`.

## Automated E2E Scans (CI-Gated)
| Route | Spec | Tags | Execution Status |
|---|---|---|---|
| `/`, `/login`, `/register`, `/restaurants`, `/about` | `tests/e2e/accessibility/accessibility.spec.ts` | `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` | Configured for CI (`.github/workflows/e2e.yml`); requires running web/admin servers |
| Admin workspace (`:3001`) | `tests/e2e/accessibility/accessibility.spec.ts` | `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` | Configured for CI; requires running admin server |

## Manual Validation Status
| Assistive Technology | Device / OS | Browser | Status |
|---|---|---|---|
| NVDA | Windows | Chrome / Firefox | Pending manual sign-off on staging |
| VoiceOver | macOS / iOS | Safari | Pending manual sign-off on staging |
| TalkBack | Android | Chrome | Pending manual sign-off on staging |

## Release Decision
- [ ] Approved
- [x] Approved with documented limitations — shared UI primitives, landmarks, keyboard/dialog focus management, storefront live announcements, and `axe-core` Playwright CI tests are implemented and unit/build-verified; live staging `axe-core` E2E and manual NVDA/VoiceOver/TalkBack sessions remain to be recorded against a running staging environment.
- [ ] Blocked
