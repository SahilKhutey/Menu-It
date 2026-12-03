import { expect, test } from '@playwright/test';

const PUBLIC_AND_ENTRY_ROUTES = ['/', '/login', '/register', '/about'];

test.describe('P13-07 Cross-Browser Console & Auth Smoke', () => {
  for (const route of PUBLIC_AND_ENTRY_ROUTES) {
    test(`renders ${route} without uncaught page errors`, async ({ page }) => {
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(route);
      await expect(page.locator('body')).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }

  test('survives offline/online transition on /', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.locator('body')).toBeVisible();

    await context.setOffline(true);
    await expect(page.locator('body')).toBeVisible();

    await context.setOffline(false);
    await expect(page.locator('body')).toBeVisible();
  });
});
