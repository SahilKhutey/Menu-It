# P13-08-02 Design System Accessibility

## Design Tokens (`packages/design-tokens/src/index.css`)
Defined root accessibility tokens:
- `--focus-outline-width: 3px`
- `--focus-outline-offset: 2px`
- `--control-min-height: 44px`
- `--control-min-width: 44px`
- `--text-line-height: 1.5`
- `--heading-line-height: 1.25`
- `--accessible-border-width: 1px`

Global `:focus-visible` outline and `@media (prefers-reduced-motion: reduce)` rules are enforced at the token layer.

## Shared Components (`packages/ui`)
- `Button`: explicit `type="button"` default, `disabled={disabled || loading}`, `aria-busy={loading || undefined}`.
- `Input`: `useId()` label/hint/error wiring (`aria-invalid`, `aria-describedby`, `role="alert"` on error).
- `Alert`: maps `destructive`/`warning` to `role="alert"` and `info`/`success` to `role="status"`.
- `VisuallyHidden`, `SkipLink`, `ErrorSummary`, `LiveRegion`: shared utilities in `packages/ui/src/components/` backed by `packages/ui/src/styles/accessibility.css`.
- `contrast.ts`: `relativeLuminance`, `contrastRatio`, and `meetsWcagAA` helpers for verifying 4.5:1 (normal text) and 3:1 (large text / UI components).
