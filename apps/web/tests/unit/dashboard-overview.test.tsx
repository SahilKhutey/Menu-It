import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardOverviewPage from '@/app/dashboard/page';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import { menuApi } from '@/services/menu-api';
import { publishingApi } from '@/services/publishing-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/dashboard',
}));

function mockSession(hasRestaurants = true) {
  vi.spyOn(authService, 'refresh').mockResolvedValue({
    success: true,
    data: { access_token: 'tok-dash-1', token_type: 'Bearer', expires_in: 900 },
    error: null,
    meta: { request_id: 'r0', timestamp: '2026-01-01T00:00:00Z' },
  });
  vi.spyOn(authService, 'me').mockResolvedValue({
    success: true,
    data: {
      id: 'user-1',
      email: 'owner@menuit.dev',
      display_name: 'Owner',
      email_verified: true,
      status: 'active',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    error: null,
    meta: { request_id: 'r0b', timestamp: '2026-01-01T00:00:00Z' },
  });
  vi.spyOn(businessContextService, 'listMyOrganizations').mockResolvedValue({
    success: true,
    data: [
      {
        id: 'org-1',
        name: 'Saffron House',
        slug: 'saffron-house',
        role: 'owner',
        currency_code: 'USD',
        timezone: 'America/New_York',
      },
    ],
    error: null,
    meta: { request_id: 'r0c', timestamp: '2026-01-01T00:00:00Z' },
  });
  vi.spyOn(businessContextService, 'getBusinessContext').mockResolvedValue({
    success: true,
    data: {
      active_organization: {
        id: 'org-1',
        name: 'Saffron House',
        slug: 'saffron-house',
        role: 'owner',
        currency_code: 'USD',
        timezone: 'America/New_York',
      },
      available_restaurants: hasRestaurants
        ? [{ id: 'rest-1', name: 'Saffron Bistro', slug: 'saffron-bistro', status: 'active' }]
        : [],
      available_branches: [],
      permissions_version: 1,
    },
    error: null,
    meta: { request_id: 'r0d', timestamp: '2026-01-01T00:00:00Z' },
  });
}

describe('Dashboard Overview Page (D-09)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders storefront health, readiness checks, and operation links for active restaurant', async () => {
    mockSession(true);

    vi.spyOn(publishingApi, 'getOverview').mockResolvedValue({
      data: {
        restaurant_id: 'rest-1',
        public_slug: 'saffron-bistro',
        publication_status: 'published',
        published_revision: 1,
        published_at: '2026-01-01T00:00:00Z',
        public_url: 'http://localhost:3000/r/saffron-bistro',
        short_url: 'http://localhost:3000/q/saffron',
        published_menus: 1,
        total_menus: 2,
        active_qr_codes: 4,
        active_custom_domains: 0,
        readiness_checks: [
          { key: 'menu', label: 'At least one menu published', passed: true },
          { key: 'hours', label: 'Operating hours configured', passed: false },
        ],
      },
    });

    vi.spyOn(publishingApi, 'getAnalyticsSummary').mockResolvedValue({
      data: {
        days: 30,
        totals: { menu_views: 120, qr_scans: 45 },
        daily: [],
      },
    });
    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 'm0', timestamp: '' },
    });

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <OrganizationContextProvider>
              <DashboardOverviewPage />
            </OrganizationContextProvider>
          </AuthProvider>
        </ToastProvider>,
      );
    });

    expect(await screen.findByText('Saffron Bistro Overview')).toBeTruthy();
    expect(await screen.findByText('LIVE')).toBeTruthy();
    expect(screen.getByText('At least one menu published')).toBeTruthy();
    expect(screen.getByText('Operating hours configured')).toBeTruthy();
    expect(screen.getByText('Action Needed')).toBeTruthy();
    expect(screen.getByText('120')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Menus' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Manage Hours' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Edit Theme' })).toBeTruthy();
  });

  it('shows onboarding callout when organization has no restaurants yet', async () => {
    mockSession(false);

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <OrganizationContextProvider>
              <DashboardOverviewPage />
            </OrganizationContextProvider>
          </AuthProvider>
        </ToastProvider>,
      );
    });

    expect(await screen.findByText('Add your first restaurant')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Manage Organizations' })).toBeTruthy();
  });

  it('toggles quick dish availability directly from operations dashboard', async () => {
    const user = userEvent.setup();
    mockSession(true);

    vi.spyOn(publishingApi, 'getOverview').mockResolvedValue({
      data: {
        restaurant_id: 'rest-1',
        public_slug: 'saffron-bistro',
        publication_status: 'published',
        published_revision: 1,
        published_at: '2026-01-01T00:00:00Z',
        public_url: 'http://localhost:3000/r/saffron-bistro',
        short_url: 'http://localhost:3000/q/saffron',
        published_menus: 1,
        total_menus: 1,
        active_qr_codes: 1,
        active_custom_domains: 0,
        readiness_checks: [{ key: 'menu', label: 'At least one menu published', passed: true }],
      },
    });
    vi.spyOn(publishingApi, 'getAnalyticsSummary').mockResolvedValue({
      data: { days: 30, totals: {}, daily: [] },
    });
    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'menu-1',
          organization_id: 'org-1',
          restaurant_id: 'rest-1',
          name: 'Dinner',
          slug: 'dinner',
          description: null,
          menu_type: 'DINNER',
          status: 'ACTIVE',
          is_default: true,
          display_order: 0,
          timezone: 'UTC',
          published_version_id: null,
          version: 1,
        },
      ],
      error: null,
      meta: { request_id: 'm1', timestamp: '' },
    });
    vi.spyOn(menuApi, 'listCategories').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'cat-1',
          menu_id: 'menu-1',
          parent_category_id: null,
          name: 'Mains',
          description: null,
          display_order: 0,
          is_visible: true,
          status: 'ACTIVE',
        },
      ],
      error: null,
      meta: { request_id: 'c1', timestamp: '' },
    });
    const dish = {
      id: 'prod-1',
      category_id: 'cat-1',
      name: 'Saffron Risotto',
      slug: 'saffron-risotto',
      short_description: null,
      description: null,
      sku: null,
      base_price_minor: 45000,
      currency_code: 'USD',
      price_display_mode: 'tax_exclusive',
      tax_rate_bps: 0,
      is_featured: false,
      display_order: 0,
      status: 'ACTIVE',
      manual_availability: 'AVAILABLE',
      stock_mode: 'UNTRACKED',
      stock_quantity: null,
      dietary_attributes: [],
      allergens: [],
      ingredient_description: null,
      version: 1,
    };
    vi.spyOn(menuApi, 'listProducts').mockResolvedValue({
      success: true,
      data: [dish],
      error: null,
      meta: { request_id: 'p1', timestamp: '' },
    });
    const availSpy = vi.spyOn(menuApi, 'updateProductAvailability').mockResolvedValue({
      success: true,
      data: { ...dish, manual_availability: 'OUT_OF_STOCK' },
      error: null,
      meta: { request_id: 'p2', timestamp: '' },
    });

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <OrganizationContextProvider>
              <DashboardOverviewPage />
            </OrganizationContextProvider>
          </AuthProvider>
        </ToastProvider>,
      );
    });

    expect(await screen.findByText('Saffron Risotto')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Mark Out' }));
    expect(availSpy).toHaveBeenCalledWith('tok-dash-1', 'org-1', 'prod-1', 'OUT_OF_STOCK');
    expect(await screen.findByText('OUT_OF_STOCK')).toBeTruthy();
  });
});
