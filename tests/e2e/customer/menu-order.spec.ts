import { expect, test } from '@playwright/test';

test('customer can view a published menu', async ({ page }) => {
  await page.goto(process.env.TEST_RESTAURANT_MENU_URL ?? '/r/pilot-bistro');

  await expect(page.getByRole('heading').first()).toBeVisible();
});

test('customer sees an empty cart initially', async ({ page }) => {
  await page.goto(process.env.TEST_RESTAURANT_MENU_URL ?? '/r/pilot-bistro');

  const cartButton = page.getByRole('button', { name: /cart/i });
  if (await cartButton.isVisible()) {
    await cartButton.click();
    await expect(page.getByText(/empty/i)).toBeVisible();
  }
});
