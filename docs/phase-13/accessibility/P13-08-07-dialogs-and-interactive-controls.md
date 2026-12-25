# P13-08-07 Dialogs and Interactive Controls

| Control | Implementation | Accessibility Behavior |
|---|---|---|
| Dialog | `packages/ui/src/components/dialog/dialog.tsx` | `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, Escape close, Tab focus trap, trigger focus restoration |
| Storefront Modals | `apps/web/src/components/public/PublicStorefrontClient.tsx` | `role="dialog"`, `aria-modal="true"`, Escape close, explicit Close buttons |
| Mobile Drawer | `apps/web/src/components/shell/MobileNavDrawer.tsx` | `returnFocusRef` restores focus to mobile menu trigger |
| Alert / Toast | `packages/ui/src/components/alert/alert.tsx` & `ToastProvider.tsx` | `role="status"` / `role="alert"`, dismiss buttons with `aria-label` |
