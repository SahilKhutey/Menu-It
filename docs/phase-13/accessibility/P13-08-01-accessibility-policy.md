# P13-08-01 Accessibility Policy

## Baseline Standard
- **Target**: WCAG 2.2 Level AA across `apps/web`, `apps/admin`, and `packages/ui`.
- **Supporting Guidance**: WAI-ARIA Authoring Practices for complex widgets; native semantic HTML preferred over custom ARIA roles.

## Release Gates & Defect Severity
| Severity | Definition | Release Handling |
|---|---|---|
| Critical | Core customer purchase, payment, admin, or kitchen workflow blocked for keyboard or screen-reader users | Block release |
| High | Essential control lacks accessible name, role, state, or keyboard focus | Block affected workflow |
| Medium | Non-critical navigation or secondary content issue | Fix or document owner + remediation plan before sign-off |
| Low | Minor descriptive or visual polish issue | Track and schedule |

## Verification Policy
Automated `axe-core` scans are required in CI but do not constitute full WCAG certification on their own. Manual keyboard, zoom/reflow, and assistive-technology (NVDA/VoiceOver/TalkBack) checks remain mandatory prior to production sign-off.
