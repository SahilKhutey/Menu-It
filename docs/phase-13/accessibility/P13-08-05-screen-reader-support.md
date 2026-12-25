# P13-08-05 Screen-Reader Support

## Announcements & Live Regions
- `LiveRegion` (`packages/ui/src/components/live-region/live-region.tsx`): renders `.visually-hidden` `role="status"` (`aria-live="polite"`) or `role="alert"` (`aria-live="assertive"`).
- `formatCartAnnouncement` and `formatOrderStatusAnnouncement` (`packages/ui/src/accessibility/announcements.ts`) provide concise, non-repetitive status updates.
- `ToastProvider` (`apps/web/src/providers/ToastProvider.tsx`) renders an `aria-live="polite"` notifications region with `role="alert"` for errors and `role="status"` for non-error notifications.
- `PublicStorefrontClient.tsx` announces cart additions and item removals via `<LiveRegion />`.
