# P13-08-03 Semantic HTML & Landmarks

## Landmark Architecture
- **Web Public Pages (`PublicLayout.tsx`)**: `<a href="#main-content" className="skip-to-content">`, `<header>`, `<nav aria-label="...">`, `<main id="main-content" tabIndex={-1}>`, and `<footer>`.
- **Web Dashboard (`AppShell.tsx` + `MainContent.tsx`)**: Skip link, collapsible `<aside>` navigation, `<header>`, `<main id="main-content" tabIndex={-1}>`, and `<footer>`.
- **Admin Workspace (`apps/admin/src/app/page.tsx`)**: `<SkipLink />`, `<header>`, and `<main id="main-content" tabIndex={-1}>`.

## Heading & Element Rules
- Single primary `<h1>` per page followed by ordered `<h2>`/`<h3>` sections.
- Native `<button type="button|submit">` for actions and `<Link>` / `<a>` for navigation.
- Multiple `<nav>` regions carry distinct `aria-label` attributes (e.g. `Main navigation`, `Menu categories`).
