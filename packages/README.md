# Menu-It Shared Packages (`packages/`)

Reusable, strictly decoupled workspace packages shared across `apps/web` and `apps/admin`.

## Active Workspace Packages

- **`packages/shared-types` (`@menu-it/shared-types`):** Shared TypeScript DTO contracts, API response envelopes, and error codes.
- **`packages/api-client` (`@menu-it/api-client`):** Shared HTTP client core (`APIClientError`, `createRequestId`, `resolveApiBaseUrl`, `buildJsonHeaders`, `executeFetchWithTimeout`, `parseSuccessEnvelope`).
- **`packages/design-tokens` (`@menu-it/design-tokens`):** WCAG 2.2 AA semantic light/dark colors, typography scales, spacing, and breakpoints.
- **`packages/theme-engine` (`@menu-it/theme-engine`):** Curated restaurant theme presets, contrast checks, CSS custom property resolvers, and `ThemeProvider` / `useOptionalTheme`.
- **`packages/ui` (`@menu-it/ui`):** Accessible React UI component library and layout primitives.
