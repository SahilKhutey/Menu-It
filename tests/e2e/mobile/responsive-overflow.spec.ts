import { expect, test } from '@playwright/test';

const ROUTES_TO_CHECK = [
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

const ADMIN_ROUTES = ['', '/organizations', '/restaurants', '/branches'];

test.describe('P13-06 Mobile Viewport & Overflow Checks', () => {
  for (const route of ROUTES_TO_CHECK) {
    test(`no horizontal overflow at 360px on ${route}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(route);
      await expect(page.locator('body')).toBeVisible();

      const metrics = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    });
  }

  for (const adminRoute of ADMIN_ROUTES) {
    test(`no horizontal overflow at 360px on admin ${adminRoute || '/'}`, async ({ page }) => {
      const adminUrl = process.env.ADMIN_BASE_URL ?? 'http://127.0.0.1:3001';
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto(`${adminUrl}${adminRoute}`);
      await expect(page.locator('body')).toBeVisible();

      const metrics = await page.evaluate(() => ({
        clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
      }));
      expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    });
  }
});
