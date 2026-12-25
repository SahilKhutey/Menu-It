# P13-08-13 Automated Regression

## Installed Tooling
- `@axe-core/playwright` (`^4.14.1`) added to root `devDependencies` alongside `@playwright/test` (`^1.65.1`).

## Test Suite (`tests/e2e/accessibility/accessibility.spec.ts`)
- Runs `AxeBuilder` with tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` across `/`, `/login`, `/register`, `/restaurants`, `/about`, and the admin workspace.
- Verifies skip link presence (`a[href="#main-content"]`), `<main>` landmark, `<h1>` visibility, keyboard `Tab` focus visibility, and accessible login form labels (`Email`, `Password`, `Sign in`).

## Scripts & CI
- `package.json`: `"test:e2e:a11y": "playwright test tests/e2e/accessibility"`.
- `.github/workflows/e2e.yml`: executes `pnpm exec playwright test tests/e2e/accessibility --project=chromium` before the full E2E suite.
