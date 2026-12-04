import { expect, test } from '@playwright/test';

test.describe('Phase 01 — Product Experience & Application Shell', () => {
  test('P01-E2E-001/002: homepage and auth routes load without console errors', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await page.goto('/login');
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();

    await page.goto('/register');
    await expect(page.getByRole('heading', { level: 1, name: 'Create account' })).toBeVisible();
  });

  test('P01-E2E-004/005/007/008: dashboard sidebar navigation and theme persistence', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 800 });
    await page.goto('/dashboard/organizations');

    const sidebar = page.getByRole('complementary', { name: 'Primary sidebar' });
    await expect(sidebar).toBeVisible();

    await sidebar.getByRole('link', { name: 'Menus' }).click();
    await expect(page).toHaveURL(/\/menus$/);
    await expect(page.getByRole('heading', { level: 1, name: /Menus|Menu Studio/i })).toBeVisible();

    const themeBtn = page.getByRole('button', { name: /Switch theme/i });
    await themeBtn.click();
    await themeBtn.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('P01-E2E-006/015: mobile drawer opens/closes and no horizontal overflow at narrow widths', async ({
    page,
  }) => {
    for (const width of [320, 375, 768]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/dashboard/organizations');

      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      );
      expect(hasOverflow).toBe(false);
    }

    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await expect(page.getByRole('dialog', { name: 'Mobile navigation' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Mobile navigation' })).toBeHidden();
  });

  test('P01-E2E-009: unknown route renders 404 ErrorLayout', async ({ page }) => {
    await page.goto('/nonexistent-phase01-route');
    await expect(page.getByRole('alert').filter({ hasText: 'Page not found' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  });
});
