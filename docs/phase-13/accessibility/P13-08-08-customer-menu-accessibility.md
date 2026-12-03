# P13-08-08 Customer Menu Accessibility

- **Storefront (`apps/web/src/components/public/PublicStorefrontClient.tsx`)**:
  - Restaurant title rendered in `<h1>` with text branch selector (`#branch-select` + `<label>`).
  - Search input (`aria-label="Search menu"`), availability checkbox (`Available only`), and dietary filter (`aria-label="Filter by dietary tag"`).
  - Category navigation wrapped in `<nav aria-label="Menu categories">`.
  - Product detail customization modal supports `Escape` dismissal, `role="dialog"`, `aria-modal="true"`, and `aria-label`.
  - QR entry routes (`/r/[slug]` and `/r/[slug]/t/[token]`) redirect to the same accessible storefront URL (`/restaurants/[slug]`).
