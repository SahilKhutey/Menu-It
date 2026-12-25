# P13-06-01 — Responsive Design System & Touch Standards

- **Breakpoints**: Small mobile (`320–374px`), Mobile (`375–767px`), Tablet (`768–1023px`), Small desktop (`1024–1279px`), Desktop (`1280px+`).
- **Touch Targets**: `44px` minimum height on primary interactive controls, buttons, and category pills.
- **Overflow & Safe Areas**: `min-width: 0` on flexible grid/flex children, `.mobile-scroll-region` for wide tables, and `.mobile-bottom-action` with `env(safe-area-inset-bottom)`.
- **Reduced Motion**: `@media (prefers-reduced-motion: reduce)` disables smooth scroll and transitions.
