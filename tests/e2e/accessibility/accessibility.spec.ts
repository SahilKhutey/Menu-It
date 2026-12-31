import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const publicRoutes = [
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/accept-invitation',
  '/restaurants',
  '/about',
  '/account',
  '/onboarding/organization',
  '/dashboard',
  '/dashboard/organizations',
  '/analytics',
  '/billing',
  '/customers',
  '/finance',
  '/kitchen',
  '/kitchen/stations',
  '/menus',
  '/operations',
  '/operations/floors',
  '/operations/reservations',
  '/orders',
  '/products',
  '/publishing',
  '/publishing/qr-codes',
  '/settings',
  '/settings/profile',
  '/settings/profile/security',
  '/settings/roles',
  '/staff',
  '/tables',
  '/platform-admin',
];
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const route of publicRoutes) {
  test(`WCAG 2.2 AA scan: ${route}`, async ({ page }) => {
    await page.goto(route, { waitUntil: 'load' });
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('h1').first()).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}

test('skip link and keyboard tab navigation work on public home page', async ({ page }) => {
  await page.goto('/', { waitUntil: 'load' });
  await page.locator('body').focus();

  await page.keyboard.press('Tab');
  const firstFocused = page.locator(':focus');
  await expect(firstFocused).toBeVisible();

  const skipLink = page.locator('a[href="#main-content"]');
  await expect(skipLink).toHaveCount(1);
});

test('login form exposes accessible labels and submit button', async ({ page }) => {
  await page.goto('/login', { waitUntil: 'domcontentloaded' });

  await expect(page.getByLabel(/email/i)).toBeVisible();
  await expect(page.getByLabel(/password/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
});

for (const adminPath of ['', '/organizations', '/restaurants', '/branches']) {
  test(`admin workspace ${adminPath || '/'} exposes skip link, main landmark, and passes axe scan`, async ({
    page,
  }) => {
    const adminUrl = process.env.ADMIN_BASE_URL ?? 'http://127.0.0.1:3001';
    await page.goto(`${adminUrl}${adminPath}`, { waitUntil: 'load' });

    await expect(page.locator('a[href="#main-content"]')).toHaveCount(1);
    await expect(page.locator('main#main-content')).toBeVisible();

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}
