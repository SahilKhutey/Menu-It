# P13-08-04 Keyboard Navigation

## Focus Management Utilities (`packages/ui/src/accessibility/focus.ts`)
- `getFocusableElements(container)`: queries visible, enabled interactive descendants (`a[href]`, `button`, `input`, `select`, `textarea`, `[tabindex]:not([tabindex="-1"])`).
- `trapTabKey(container, event)`: wraps `Tab` and `Shift+Tab` within active modal dialogs.

## Keyboard Patterns Verified
- `Tab` / `Shift+Tab` moves logically across header links, filters, product cards, cart drawer, and forms.
- `Enter` / `Space` activates buttons and toggles.
- `Escape` closes `@menu-it/ui` `Dialog`, `MobileNavDrawer`, and storefront product/cart dialogs, returning focus to the invoking control in `Dialog`.
