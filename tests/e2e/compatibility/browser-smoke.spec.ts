import { expect, test } from '@playwright/test';

const PUBLIC_AND_ENTRY_ROUTES = ['/', '/login', '/register', '/about'];
const API_BASE =
  process.env.E2E_API_BASE_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  'http://127.0.0.1:8000/api/v1';

async function isApiReachable(): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/health`);
    return res.ok;
  } catch {
    return false;
  }
}

test.describe('P13-07 Cross-Browser Console & Auth Smoke', () => {
  for (const route of PUBLIC_AND_ENTRY_ROUTES) {
    test(`renders ${route} without uncaught page errors`, async ({ page }) => {
      const apiUp = await isApiReachable();
      if (!apiUp) {
        // Cross-browser smoke CI does not start the FastAPI server; stub bootstrap probes
        // with proper CORS headers so WebKit does not report offline-connection CORS errors.
        await page.route('**/api/v1/**', async (intercepted) => {
          const req = intercepted.request();
          const origin = req.headers()['origin'] ?? 'http://127.0.0.1:3000';
          const corsHeaders = {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Request-ID',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          };
          if (req.method() === 'OPTIONS') {
            await intercepted.fulfill({ status: 204, headers: corsHeaders });
            return;
          }
          if (req.url().includes('/system/capabilities')) {
            await intercepted.fulfill({
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              body: JSON.stringify({
                application: 'Menu-It',
                version: '0.1.0',
                environment: 'test',
                api_prefix: '/api/v1',
                defaults: { locale: 'en', timezone: 'Asia/Kolkata', currency: 'INR' },
                payments: {
                  enabled: false,
                  gateway_mode: 'disabled',
                  online_payments_enabled: false,
                  provider: 'cash',
                },
                notifications: { email_enabled: false, email_provider: 'console' },
                storage: { backend: 'local', max_upload_bytes: 10485760 },
                rate_limit_enabled: false,
                modules: [],
              }),
            });
            return;
          }
          await intercepted.fulfill({
            status: 401,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              success: false,
              data: null,
              error: { code: 'UNAUTHORIZED', message: 'Not authenticated.' },
              meta: { request_id: 'smoke', timestamp: new Date().toISOString() },
            }),
          });
        });
      }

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
