# P13-08-06 Forms and Validation

## Accessible Form Controls
- `@menu-it/ui` `Input`, `Textarea`, `Select`, `Checkbox`, and `Switch` associate `<label htmlFor={id}>` via `useId()`.
- Validation errors set `aria-invalid={true}`, link via `aria-describedby`, and render `role="alert"` messages.
- `ErrorSummary` (`packages/ui/src/components/error-summary/error-summary.tsx`) provides a focusable `role="alert"` summary with anchor links to each invalid control ID.

## Verified Forms
- Login (`apps/web/src/app/(auth)/login/page.tsx`) and registration (`apps/web/src/app/(auth)/register/page.tsx`) expose labelled `Email` and `Password` controls and explicit submit buttons.
- Storefront takeaway checkout input (`#takeaway-customer-name`) has an explicit `<label htmlFor>` and `aria-label`.
