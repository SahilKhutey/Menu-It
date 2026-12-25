import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProductsModulePage from '@/app/(dashboard)/products/page';
import StaffManagementPage from '@/app/(dashboard)/staff/page';
import RestaurantBranchOverridesPage from '@/app/dashboard/restaurants/[restaurantId]/settings/branches/page';
import { PublicStorefrontClient, type PublicStorefrontData } from '@/components/public/PublicStorefrontClient';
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

function mockWorkspace() {
  vi.spyOn(authService, 'refresh').mockResolvedValue({
    success: true,
    data: { access_token: 'tok-p2-1', token_type: 'Bearer', expires_in: 900 },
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
        name: 'Horizon Hospitality',
        slug: 'horizon',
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
        name: 'Horizon Hospitality',
        slug: 'horizon',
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

describe('Products Catalog, Staff Hub & Operating Hours', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists cross-menu products, filters results, and toggles dish availability on ProductsModulePage', async () => {
    const user = userEvent.setup();
    mockWorkspace();

    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'menu-1',
          organization_id: 'org-1',
          restaurant_id: 'rest-1',
          name: 'All Day',
          slug: 'all-day',
          description: null,
          menu_type: 'GENERAL',
          status: 'ACTIVE',
          is_default: true,
          display_order: 0,
          timezone: 'Asia/Kolkata',
          published_version_id: null,
          version: 1,
        },
      ],
      error: null,
      meta: { request_id: 'm1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(menuApi, 'listCategories').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'cat-1',
          menu_id: 'menu-1',
          parent_category_id: null,
          name: 'Starters',
          description: null,
          display_order: 0,
          is_visible: true,
          status: 'ACTIVE',
        },
      ],
      error: null,
      meta: { request_id: 'c1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(menuApi, 'listProducts').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'prod-1',
          category_id: 'cat-1',
          name: 'Truffle Paneer',
          slug: 'truffle-paneer',
          short_description: 'Chargrilled cottage cheese',
          description: null,
          sku: 'TP-01',
          base_price_minor: 42500,
          currency_code: 'INR',
          price_display_mode: 'FIXED',
          tax_rate_bps: 500,
          is_featured: false,
          display_order: 0,
          status: 'ACTIVE',
          manual_availability: 'AVAILABLE',
          stock_mode: 'UNLIMITED',
          stock_quantity: null,
          dietary_attributes: ['VEGETARIAN'],
          allergens: [],
          ingredient_description: null,
          version: 1,
        },
      ],
      error: null,
      meta: { request_id: 'p1', timestamp: '2026-01-01T00:00:00Z' },
    });
    const availSpy = vi.spyOn(menuApi, 'updateProductAvailability').mockResolvedValue({
      success: true,
      data: {
        id: 'prod-1',
        category_id: 'cat-1',
        name: 'Truffle Paneer',
        slug: 'truffle-paneer',
        short_description: 'Chargrilled cottage cheese',
        description: null,
        sku: 'TP-01',
        base_price_minor: 42500,
        currency_code: 'INR',
        price_display_mode: 'FIXED',
        tax_rate_bps: 500,
        is_featured: false,
        display_order: 0,
        status: 'ACTIVE',
        manual_availability: 'OUT_OF_STOCK',
        stock_mode: 'UNLIMITED',
        stock_quantity: null,
        dietary_attributes: ['VEGETARIAN'],
        allergens: [],
        ingredient_description: null,
        version: 2,
      },
      error: null,
      meta: { request_id: 'p2', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <ToastProvider>
            <ProductsModulePage />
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

    expect(screen.getByTestId('total-dishes').textContent).toBe('1');
    expect(screen.getByText('Truffle Paneer')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Mark Truffle Paneer out of stock' }));
    expect(availSpy).toHaveBeenCalledWith('tok-p2-1', 'org-1', 'prod-1', 'OUT_OF_STOCK');
    expect(screen.getByText('OUT_OF_STOCK')).toBeTruthy();
  });

  it('lists organization members and sends new team invitations on StaffManagementPage', async () => {
    const user = userEvent.setup();
    mockWorkspace();

    vi.spyOn(orgApi, 'listOrgMembers').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'mem-1',
          organization_id: 'org-1',
          user_id: 'user-1',
          role: 'owner',
          status: 'active',
          joined_at: '2026-01-01T00:00:00Z',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      error: null,
      meta: { request_id: 's1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(orgApi, 'listOrgInvitations').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 's2', timestamp: '2026-01-01T00:00:00Z' },
    });
    const inviteSpy = vi.spyOn(orgApi, 'createOrgInvitation').mockResolvedValue({
      success: true,
      data: {
        id: 'inv-1',
        organization_id: 'org-1',
        email: 'souschef@horizon.dev',
        role: 'manager',
        status: 'pending',
        expires_at: '2026-01-10T00:00:00Z',
        created_at: '2026-01-01T00:00:00Z',
      },
      error: null,
      meta: { request_id: 's3', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <ToastProvider>
            <StaffManagementPage />
          </ToastProvider>
        </OrganizationContextProvider>
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('User user-1')).toBeTruthy();

    await user.type(screen.getByLabelText('Team member email'), 'souschef@horizon.dev');
    await user.click(screen.getByRole('button', { name: 'Send Invitation' }));

    expect(inviteSpy).toHaveBeenCalledWith(
      'org-1',
      { email: 'souschef@horizon.dev', role: 'manager' },
      'tok-p2-1',
    );
  });

  it('enables branch hours override and calls replaceHours on RestaurantBranchOverridesPage', async () => {
    const user = userEvent.setup();
    mockWorkspace();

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
      meta: { request_id: 'b1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 'b2', timestamp: '2026-01-01T00:00:00Z' },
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
        total_menus: 0,
        published_menus: 0,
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
        public_phone: null,
        enabled_services: ['DINE_IN'],
        operational_settings: {},
        revision: 1,
        schedule_override_enabled: false,
        service_override_enabled: false,
        settings: {},
        weekly_hours: { '0': [{ opens_at: '09:00', closes_at: '22:00', closes_next_day: false }] },
      },
      error: null,
      meta: { request_id: 'b3', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(branchConfigApi, 'updateConfiguration').mockResolvedValue({
      success: true,
      data: {
        id: 'cfg-1',
        branch_id: 'br-1',
        schedule_override_enabled: true,
        service_override_enabled: false,
        settings: {},
        revision: 2,
      },
      error: null,
      meta: { request_id: 'b4', timestamp: '2026-01-01T00:00:00Z' },
    });
    const hoursSpy = vi.spyOn(branchConfigApi, 'replaceHours').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 'b5', timestamp: '2026-01-01T00:00:00Z' },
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
    });

    await user.click(
      screen.getByRole('checkbox', { name: /Override weekly operating hours for this branch/i }),
    );
    expect(screen.getByLabelText('Monday opens')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Save Branch Overrides' }));
    expect(hoursSpy).toHaveBeenCalledWith(
      'br-1',
      'rest-1',
      expect.arrayContaining([expect.objectContaining({ day_of_week: 0 })]),
      expect.objectContaining({ organizationId: 'org-1', token: 'tok-p2-1' }),
    );
  });

  it('displays today badge and expandable weekly operating hours on PublicStorefrontClient', async () => {
    const user = userEvent.setup();
    const storefront: PublicStorefrontData = {
      public_slug: 'city-bistro',
      display_name: 'City Bistro',
      currency_code: 'INR',
      weekly_hours: {
        '0': [{ opens_at: '08:00', closes_at: '20:00', closes_next_day: false }],
        '1': [{ opens_at: '08:00', closes_at: '20:00', closes_next_day: false }],
        '2': [{ opens_at: '08:00', closes_at: '20:00', closes_next_day: false }],
        '3': [{ opens_at: '08:00', closes_at: '20:00', closes_next_day: false }],
        '4': [{ opens_at: '08:00', closes_at: '22:00', closes_next_day: false }],
        '5': [{ opens_at: '09:00', closes_at: '22:00', closes_next_day: false }],
        '6': [],
      },
      menus: [],
    };

    render(<PublicStorefrontClient storefront={storefront} />);

    expect(screen.getByTestId('today-hours-badge')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'View weekly hours' }));

    const panel = screen.getByTestId('weekly-hours-panel');
    expect(panel.textContent).toContain('Monday');
    expect(panel.textContent).toContain('08:00 - 20:00');
    expect(panel.textContent).toContain('Closed');
  });
});
