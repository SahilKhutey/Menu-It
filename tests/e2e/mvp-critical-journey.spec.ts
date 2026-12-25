import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const API_BASE =
  process.env.E2E_API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  'http://127.0.0.1:8000/api/v1';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function isApiReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

test.describe('Phase 08 — Complete MVP Owner-to-Customer E2E Journey', () => {
  test('owner registers, configures restaurant/menu/media/theme, publishes QR, and reflects live item changes publicly', async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(120_000);

    const apiUp = await isApiReachable();
    if (process.env.E2E_REQUIRE_API === '1') {
      expect(apiUp, `Backend API must be reachable at ${API_BASE}`).toBe(true);
    } else if (!apiUp) {
      test.skip(true, `Start FastAPI backend at ${API_BASE} or set E2E_REQUIRE_API=1`);
      return;
    }

    const suffix = `${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
    const email = `owner-${suffix}@menuit-e2e.dev`;
    const password = 'MenuItPilot2026!';
    const orgName = `Horizon Group ${suffix}`;
    const restName = `Bistro Horizon ${suffix}`;
    const restSlug = `bistro-horizon-${suffix}`;

    // 1. Register new restaurant owner
    await page.goto('/register');
    await page.getByLabel('Full name').fill('Pilot Owner');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByLabel('Confirm password').fill(password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByRole('heading', { name: 'Account created' })).toBeVisible();

    // 2. Log in
    await page.getByRole('link', { name: 'Sign in to workspace' }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/dashboard\/organizations$/);

    // 3. Create organization via onboarding flow
    await page.getByRole('main').locator('a[href="/onboarding/organization"]').first().click();
    await expect(page).toHaveURL(/\/onboarding\/organization$/);
    await page.getByLabel('Organization Name').fill(orgName);
    await page.getByRole('button', { name: 'Create Organization' }).click();
    await expect(page).toHaveURL(/\/dashboard\/organizations\/[^/]+$/);
    await expect(page.getByRole('heading', { name: orgName })).toBeVisible();

    // 4. Create restaurant under organization
    await page.getByRole('link', { name: /Manage Restaurants/i }).click();
    await expect(page).toHaveURL(/\/dashboard\/organizations\/[^/]+\/restaurants$/);
    const orgUrlMatch = page.url().match(/\/dashboard\/organizations\/([^/]+)\/restaurants$/);
    const organizationId = orgUrlMatch?.[1];
    expect(organizationId).toBeTruthy();
    await page.locator('a[href$="/restaurants/new"]').first().click();
    await expect(page).toHaveURL(/\/restaurants\/new$/);
    await page.getByLabel('Restaurant Name').fill(restName);
    await page.getByLabel('Slug').fill(restSlug);
    await page.getByRole('button', { name: 'Create Restaurant' }).click();
    await expect(page).toHaveURL(/\/dashboard\/organizations\/[^/]+\/restaurants$/);
    await expect(page.getByText(restName)).toBeVisible();

    // Enter restaurant settings (avoid sidebar /settings collision)
    await page.locator('a[href*="/dashboard/restaurants/"][href$="/settings"]').first().click();
    await expect(page).toHaveURL(/\/dashboard\/restaurants\/[^/]+\/settings$/);
    const settingsUrlMatch = page.url().match(/\/dashboard\/restaurants\/([^/]+)\/settings/);
    const restaurantId = settingsUrlMatch?.[1];
    expect(restaurantId).toBeTruthy();

    // 5. Configure profile & operating hours
    await page
      .locator(`a[href="/dashboard/restaurants/${restaurantId}/settings/profile"]`)
      .click();
    await expect(page).toHaveURL(/\/settings\/profile$/);
    await expect(page.getByLabel('Display Name')).toHaveValue(restName);
    await page.getByLabel('Cuisine Type').fill('Modern Indian');
    await page
      .getByLabel('Short Description')
      .fill('Wood-fired regional small plates and artisanal curries.');
    await page.getByRole('button', { name: 'Save Profile' }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();

    await page.goto(`/dashboard/restaurants/${restaurantId}/settings/hours`);
    await page.getByRole('button', { name: 'Save Weekly Hours' }).click();
    await expect(page.getByText('Weekly schedule saved.')).toBeVisible();

    // 6. Customize visual theme & menu appearance before publishing
    await page.goto(`/dashboard/restaurants/${restaurantId}/settings/branding`);
    await page.getByRole('button', { name: /Rustic/i }).click();
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Save Branding' }).click();
    await expect(page.getByText('Branding updated in draft.')).toBeVisible();

    await page.goto(`/dashboard/restaurants/${restaurantId}/settings/menu-appearance`);
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Save appearance draft' }).click();
    await expect(page.getByText(/appearance|saved/i).first()).toBeVisible();

    // 7. Create menu, category, item with dietary labels & image, preview draft & publish
    await page.goto('/menus');
    await expect(page.getByLabel('Active restaurant')).toHaveValue(restaurantId!);
    await page.getByLabel('Menu name').fill('Evening Tasting');
    await page.getByLabel('Set as primary restaurant menu').check();
    await page.getByRole('button', { name: 'Create menu' }).click();
    await expect(page.getByText('Evening Tasting')).toBeVisible();

    await page.getByRole('link', { name: 'Open editor for Evening Tasting' }).click();
    await expect(page).toHaveURL(/\/menus\/[^/]+$/);

    await page.getByLabel('New Category Name').fill('Starters');
    await page.getByRole('button', { name: 'Add Category' }).click();
    await expect(page.getByRole('button', { name: 'Starters', exact: true })).toBeVisible();

    await page.getByRole('button', { name: '+ Add Item' }).click();
    await page.getByLabel('Item Name').fill('Truffle Paneer');
    await page.getByLabel(/Base Price/).fill('425');
    await page.getByLabel('Vegetarian').check();
    await page.getByLabel('DAIRY').check();

    // Upload real 1x1 PNG image through ImageUploader and assert upload preview appears
    const fileInput = page.locator('input[type="file"]');
    await fileInput.setInputFiles({
      name: 'truffle-paneer.png',
      mimeType: 'image/png',
      buffer: Buffer.from(SAMPLE_PNG_BASE64, 'base64'),
    });
    await expect(page.getByAltText('Truffle Paneer')).toBeVisible();

    await page.getByRole('button', { name: 'Create Item' }).click();
    await expect(page.getByText('Truffle Paneer', { exact: true })).toBeVisible();
    await expect(page.getByText('VEGETARIAN', { exact: true })).toBeVisible();

    // Preview draft before publishing
    await page.getByRole('button', { name: 'Preview Draft' }).click();
    const previewDialog = page.getByRole('dialog');
    await expect(previewDialog).toBeVisible();
    await expect(previewDialog.getByText('Truffle Paneer', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(previewDialog).toBeHidden();

    // Publish menu version v1
    await page.getByRole('button', { name: 'Publish Menu Version' }).click();
    await expect(page.getByText('Version v1', { exact: true })).toBeVisible();

    // 8. Publish storefront & generate QR code
    await page.goto('/publishing');
    await expect(page.getByText('Public Storefront Status')).toBeVisible();
    await page.getByRole('button', { name: 'Publish Storefront' }).click();
    await expect(page.getByText('PUBLISHED', { exact: true })).toBeVisible();

    await page.goto('/publishing/qr-codes');
    await page.getByLabel('Label').fill('Main Entrance');
    const [qrResp] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/qr-codes') && res.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Generate QR' }).click(),
    ]);
    expect(qrResp.ok()).toBe(true);
    const qrData = ((await qrResp.json()) as { data: { id: string; code: string; target_url: string } })
      .data;
    await expect(page.getByText('Main Entrance', { exact: true })).toBeVisible();
    await expect(page.getByText(qrData.target_url, { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Preview SVG for QR code Main Entrance' }).click();
    const qrCard = page.getByTestId('printable-qr-card');
    await expect(qrCard).toBeVisible();
    await expect(qrCard.locator('svg')).toBeVisible();

    // Verify PNG download endpoint responds cleanly with image/png
    const [pngResp] = await Promise.all([
      page.waitForResponse((res) => res.url().endsWith('/png') && res.status() === 200),
      page.getByRole('button', { name: 'Download PNG for QR code Main Entrance' }).click(),
    ]);
    expect(pngResp.headers()['content-type']).toContain('image/png');

    // Verify public QR resolution & public storefront API require no auth
    const qrResolveRes = await request.get(`${API_BASE}/public/qr/${encodeURIComponent(qrData.code)}`);
    expect(qrResolveRes.ok()).toBe(true);
    const publicApiRes = await request.get(`${API_BASE}/public/storefront/${restSlug}`);
    expect(publicApiRes.ok()).toBe(true);

    // 9. Customer scans QR link without logging in + WCAG 2.2 AA check
    const customerContext = await browser.newContext();
    try {
      const customerPage = await customerContext.newPage();
      await customerPage.setViewportSize({ width: 390, height: 844 });
      await customerPage.goto(`/r/${restSlug}?qr=${encodeURIComponent(qrData.code)}`);
      await expect(customerPage).toHaveURL(new RegExp(`/restaurants/${restSlug}$`));

      await expect(customerPage.getByRole('heading', { name: restName })).toBeVisible();
      await expect(
        customerPage.getByRole('heading', { name: 'Truffle Paneer' }).first(),
      ).toBeVisible();
      await expect(customerPage.getByText('Available', { exact: true }).first()).toBeVisible();
      await expect(customerPage.getByAltText('Truffle Paneer').first()).toBeVisible();

      const a11yResults = await new AxeBuilder({ page: customerPage })
        .withTags(WCAG_TAGS)
        .analyze();
      expect(a11yResults.violations, JSON.stringify(a11yResults.violations, null, 2)).toEqual([]);

      // 10. Owner toggles item availability from Operations Dashboard (Phase 07)
      await page.goto('/dashboard');
      await expect(page.getByText('Truffle Paneer', { exact: true }).first()).toBeVisible();
      await page.getByRole('button', { name: 'Mark Out' }).first().click();
      await expect(page.getByText('OUT_OF_STOCK', { exact: true }).first()).toBeVisible();

      // 11. Customer refreshes QR destination without changing QR code and sees Sold Out
      await customerPage.reload();
      await expect(customerPage.getByText('Sold Out', { exact: true }).first()).toBeVisible();

      // 12. Owner checks Menu & QR Engagement analytics
      await page.goto('/analytics');
      await expect(page.getByTestId('kpi-qr-scans')).toBeVisible();
      await expect(async () => {
        const scans = Number((await page.getByTestId('kpi-qr-scans').textContent()) || '0');
        expect(scans).toBeGreaterThanOrEqual(1);
      }).toPass({ timeout: 10_000 });
      await page.getByRole('tab', { name: 'Menu & QR Engagement' }).click();
      await expect(page.getByText('Main Entrance', { exact: true })).toBeVisible();

      // 13. Owner creates a branch, configures branch overrides & menu selection, and verifies storefront
      await page.goto(
        `/dashboard/organizations/${organizationId}/restaurants/${restaurantId}/branches/new`,
      );
      await page.getByLabel('Branch Name').fill('Patio Lounge');
      await page.getByLabel('City').fill('Bengaluru');
      await page.getByRole('button', { name: 'Create Branch' }).click();
      await expect(page).toHaveURL(
        new RegExp(`/dashboard/organizations/${organizationId}/restaurants/${restaurantId}/branches$`),
      );

      await page.goto(`/dashboard/restaurants/${restaurantId}/settings/branches`);
      await expect(page.getByRole('heading', { name: 'Branch Overrides & Menu Selection' })).toBeVisible();
      const overrideName = `${restName} Patio`;
      await page.getByLabel('Display name override').fill(overrideName);
      await page.getByRole('checkbox', { name: /Restrict menus for this branch/i }).check();
      await page.getByRole('button', { name: 'Save Branch Overrides' }).click();
      await expect(page.getByText('Branch overrides saved.')).toBeVisible();

      await customerPage.goto(`/restaurants/${restSlug}?branch=patio-lounge`);
      await expect(customerPage.getByRole('heading', { name: overrideName })).toBeVisible();
      await expect(customerPage.getByTestId('active-branch-badge')).toContainText('Patio Lounge');
    } finally {
      await customerContext.close();
    }
  });
});
