import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AnalyticsModulePage from '@/app/(dashboard)/analytics/page';
import RestaurantBranchOverridesPage from '@/app/dashboard/restaurants/[restaurantId]/settings/branches/page';
import { PublicStorefrontClient, type PublicStorefrontData } from '@/components/public/PublicStorefrontClient';
import { analyticsAdminApi } from '@/lib/api/analytics-admin';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import { menuApi } from '@/services/menu-api';
import * as orgApi from '@/services/org-api';
import { publishingApi } from '@/services/publishing-api';
import { branchConfigApi } from '@/services/restaurant-config-api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ restaurantId: 'rest-1' }),
}));

function mockAuthenticatedWorkspace() {
  vi.spyOn(authService, 'refresh').mockResolvedValue({
    success: true,
    data: { access_token: 'tok-branch-1', token_type: 'Bearer', expires_in: 900 },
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
        name: 'Bistro Group',
        slug: 'bistro-group',
        role: 'owner',
        currency_code: 'INR',
        timezone: 'Asia/Kolkata',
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
        name: 'Bistro Group',
        slug: 'bistro-group',
        role: 'owner',
        currency_code: 'INR',
        timezone: 'Asia/Kolkata',
      },
      available_restaurants: [{ id: 'rest-1', name: 'City Bistro', slug: 'city-bistro', status: 'active' }],
      available_branches: [
        {
          id: 'br-1',
          restaurant_id: 'rest-1',
          name: 'Airport Kiosk',
          slug: 'airport',
          timezone: 'Asia/Kolkata',
          status: 'active',
        },
      ],
      permissions_version: 1,
    },
    error: null,
    meta: { request_id: 'r0d', timestamp: '2026-01-01T00:00:00Z' },
  });
}

describe('Branch Overrides, Menu Analytics & Storefront Branch Support', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('configures branch menu selection, overrides, and confirms reset on RestaurantBranchOverridesPage', async () => {
    const user = userEvent.setup();
    mockAuthenticatedWorkspace();

    vi.spyOn(orgApi, 'listRestaurantBranches').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'br-1',
          organization_id: 'org-1',
          restaurant_id: 'rest-1',
          name: 'Airport Kiosk',
          slug: 'airport',
          city: 'Bengaluru',
          country_code: 'IN',
          timezone: 'Asia/Kolkata',
          status: 'active',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      error: null,
      meta: { request_id: 'r1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'menu-1',
          organization_id: 'org-1',
          restaurant_id: 'rest-1',
          name: 'All Day Menu',
          slug: 'all-day',
          description: null,
          menu_type: 'standard',
          status: 'ACTIVE',
          is_default: true,
          display_order: 0,
          timezone: 'Asia/Kolkata',
          published_version_id: 'ver-1',
          version: 1,
        },
        {
          id: 'menu-2',
          organization_id: 'org-1',
          restaurant_id: 'rest-1',
          name: 'Lunch Express',
          slug: 'lunch-express',
          description: 'Fast weekday combo',
          menu_type: 'lunch',
          status: 'ACTIVE',
          is_default: false,
          display_order: 1,
          timezone: 'Asia/Kolkata',
          published_version_id: 'ver-2',
          version: 1,
        },
      ],
      error: null,
      meta: { request_id: 'r2', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(publishingApi, 'getOverview').mockResolvedValue({
      data: {
        restaurant_id: 'rest-1',
        public_slug: 'city-bistro',
        public_url: '/r/city-bistro',
        short_url: '/r/city-bistro',
        publication_status: 'published',
        published_revision: 1,
        published_at: '2026-01-01T00:00:00Z',
        total_menus: 2,
        published_menus: 2,
        active_qr_codes: 0,
        active_custom_domains: 0,
        readiness_checks: [],
      },
    });
    vi.spyOn(branchConfigApi, 'getConfiguration').mockResolvedValue({
      success: true,
      data: {
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        branch_id: 'br-1',
        display_name: 'City Bistro',
        timezone: 'Asia/Kolkata',
        currency_code: 'INR',
        public_phone: '+91 8000 0000',
        enabled_services: ['DINE_IN', 'DELIVERY'],
        operational_settings: {},
        revision: 1,
        display_name_override: null,
        public_phone_override: null,
        schedule_override_enabled: false,
        service_override_enabled: false,
        settings: {},
      },
      error: null,
      meta: { request_id: 'r3', timestamp: '2026-01-01T00:00:00Z' },
    });
    const updateCfgSpy = vi.spyOn(branchConfigApi, 'updateConfiguration').mockResolvedValue({
      success: true,
      data: {
        id: 'cfg-1',
        branch_id: 'br-1',
        display_name_override: 'Airport Express',
        public_phone_override: null,
        schedule_override_enabled: false,
        service_override_enabled: false,
        settings: { menu_ids: ['menu-2'], default_menu_id: 'menu-2' },
        revision: 2,
      },
      error: null,
      meta: { request_id: 'r4', timestamp: '2026-01-01T00:00:00Z' },
    });
    const resetSpy = vi.spyOn(branchConfigApi, 'resetConfiguration').mockResolvedValue({
      success: true,
      data: { branch_id: 'br-1', revision: 3, reset: true },
      error: null,
      meta: { request_id: 'r5', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <ToastProvider>
            <RestaurantBranchOverridesPage />
          </ToastProvider>
        </OrganizationContextProvider>
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText(/City Bistro/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Preview Branch Storefront/i }).getAttribute('href')).toBe(
      '/restaurants/city-bistro?branch=airport',
    );

    await user.type(screen.getByLabelText('Display name override'), 'Airport Express');
    await user.click(screen.getByLabelText(/Restrict menus for this branch/i));
    // Uncheck All Day Menu so only Lunch Express remains
    await user.click(screen.getByRole('checkbox', { name: /All Day Menu/i }));
    await user.selectOptions(screen.getByLabelText('Default menu for this location'), 'menu-2');
    await user.click(screen.getByRole('button', { name: 'Save Branch Overrides' }));

    expect(updateCfgSpy).toHaveBeenCalledWith(
      'br-1',
      'rest-1',
      expect.objectContaining({
        display_name_override: 'Airport Express',
        settings: {
          menu_ids: ['menu-2'],
          default_menu_id: 'menu-2',
        },
      }),
      expect.objectContaining({ organizationId: 'org-1', token: 'tok-branch-1' }),
    );

    await user.click(screen.getByRole('button', { name: 'Reset Branch Overrides' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Reset' }));

    expect(resetSpy).toHaveBeenCalledWith(
      'br-1',
      'rest-1',
      { reset_schedule: true, reset_services: true, reset_menus: true },
      expect.objectContaining({ organizationId: 'org-1', token: 'tok-branch-1' }),
    );
  });

  it('loads digital menu and QR engagement analytics after auth context hydrates', async () => {
    const user = userEvent.setup();
    mockAuthenticatedWorkspace();

    vi.spyOn(analyticsAdminApi, 'getOverview').mockResolvedValue({
      total_orders: 12,
      unique_customers: 9,
      returning_customers: 3,
      currencies: {},
      freshness_timestamp: '2026-01-01T12:00:00Z',
    });
    vi.spyOn(analyticsAdminApi, 'getProducts').mockResolvedValue([]);
    vi.spyOn(analyticsAdminApi, 'compareBranches').mockResolvedValue([]);
    vi.spyOn(analyticsAdminApi, 'listWebhooks').mockResolvedValue([]);
    vi.spyOn(analyticsAdminApi, 'listExports').mockResolvedValue([]);
    const summarySpy = vi.spyOn(publishingApi, 'getAnalyticsSummary').mockResolvedValue({
      data: {
        days: 30,
        totals: {
          menu_view: 42,
          qr_scan: 18,
          item_view: 7,
          search_query: 3,
        },
        daily: [
          {
            date: '2026-01-01',
            menu_view: 42,
            qr_scan: 18,
            item_view: 7,
            search_query: 3,
          },
        ],
      },
    });
    vi.spyOn(publishingApi, 'listQrCodes').mockResolvedValue({
      data: [
        {
          id: 'qr-1',
          restaurant_id: 'rest-1',
          branch_id: 'br-1',
          code: 'TBL4',
          label: 'Patio Table 4',
          target_type: 'table',
          table_number: '4',
          target_url: '/r/city-bistro/t/TBL4',
          scan_count: 18,
          is_active: true,
          created_at: '2026-01-01T00:00:00Z',
        },
      ],
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <AnalyticsModulePage />
        </OrganizationContextProvider>
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('kpi-menu-views').textContent).toBe('42');
    expect(screen.getByTestId('kpi-qr-scans').textContent).toBe('18');
    expect(summarySpy).toHaveBeenCalledWith('tok-branch-1', 'org-1', 'rest-1', 30);

    await user.click(screen.getByRole('tab', { name: 'Menu & QR Engagement' }));
    expect(screen.getByText('2026-01-01')).toBeTruthy();
    expect(screen.getByText('Patio Table 4')).toBeTruthy();

    await user.selectOptions(screen.getByLabelText('Menu engagement window'), '90');
    expect(summarySpy).toHaveBeenCalledWith('tok-branch-1', 'org-1', 'rest-1', 90);
  });

  it('displays active branch display override, phone, and service overrides on PublicStorefrontClient', () => {
    const branchStorefront: PublicStorefrontData = {
      public_slug: 'city-bistro',
      display_name: 'City Bistro',
      currency_code: 'INR',
      enabled_services: ['DINE_IN', 'DELIVERY'],
      branches: [{ id: 'br-1', name: 'Airport Kiosk', slug: 'airport', city: 'Bengaluru' }],
      active_branch: {
        id: 'br-1',
        name: 'Airport Kiosk',
        slug: 'airport',
        city: 'Bengaluru',
        display_name_override: 'Airport Express Lounge',
        public_phone_override: '+1 555 0999',
        service_override_enabled: true,
        enabled_services: ['PICKUP'],
      },
      menus: [],
    };

    render(<PublicStorefrontClient storefront={branchStorefront} initialBranchSlug="airport" />);

    expect(screen.getByRole('heading', { name: 'Airport Express Lounge' })).toBeTruthy();
    expect(screen.getByTestId('active-branch-badge').textContent).toContain('Airport Kiosk');
    expect(screen.getByText('+1 555 0999')).toBeTruthy();
    expect(screen.getByText('PICKUP')).toBeTruthy();
    expect(screen.queryByText('DELIVERY')).toBeNull();
  });
});
