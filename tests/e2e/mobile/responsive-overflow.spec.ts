import { expect, test } from '@playwright/test';

const ROUTES_TO_CHECK = [
  '/',
  '/login',
  '/restaurants',
  '/about',
  '/account',
  '/onboarding/organization',
  '/dashboard/organizations',
  '/menus',
  '/orders',
  '/kitchen',
  '/operations',
  '/publishing',
  '/settings',
  '/analytics',
  '/customers',
  '/platform-admin',
];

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
});
