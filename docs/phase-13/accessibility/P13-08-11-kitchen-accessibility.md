# P13-08-11 Kitchen Accessibility

- **Kitchen Display (`apps/web/src/app/(dashboard)/kitchen/page.tsx`)**:
  - Uses `AppShell` + `PageContainer` landmarks and labelled `Select` controls (`Branch`, station filter).
  - Ticket and preparation statuses are rendered with visible text labels (`Badge`) rather than color alone.
  - Ticket actions use native `<Button type="button">` controls with keyboard focus visibility.
  - Polling refreshes (`loadDashboard`) update ticket state without stealing keyboard focus.
  - Preserves Phase 08 (order lifecycle) and Phase 10 (kitchen ticket) state ownership boundaries.
