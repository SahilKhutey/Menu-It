# P13-08-09 Checkout Accessibility

- **Cart & Checkout (`apps/web/src/components/public/PublicStorefrontClient.tsx`)**:
  - Cart drawer uses `role="dialog"`, `aria-modal="true"`, `aria-label="Your Order Cart"`, and `Escape` key dismissal.
  - Item removal buttons expose product-specific accessible names (`Remove ${item.product_name} from cart`).
  - Cart additions and removals emit polite screen-reader updates via `<LiveRegion />` + `formatCartAnnouncement`.
  - Takeaway customer name input includes `<label htmlFor="takeaway-customer-name">` and `aria-label`.
  - Server-side ordering API (`apps/api`) remains the sole source of truth for pricing, taxes, availability, and totals.
