import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MenusStudioPage from '@/app/(dashboard)/menus/page';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import { menuApi } from '@/services/menu-api';

describe('P05-01 Menu Studio', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('lists menus and creates a new menu', async () => {
    const user = userEvent.setup();

    vi.spyOn(authService, 'refresh').mockResolvedValue({
      success: true,
      data: { access_token: 'jwt-1', token_type: 'Bearer', expires_in: 600 },
      error: null,
      meta: { request_id: 'r1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(authService, 'me').mockResolvedValue({
      success: true,
      data: {
        id: 'u1',
        email: 'owner@example.com',
        display_name: 'Owner',
        email_verified: true,
        status: 'active',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
      error: null,
      meta: { request_id: 'r2', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(businessContextService, 'listMyOrganizations').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'org-1',
          name: 'Org One',
          slug: 'org-one',
          role: 'owner',
          currency_code: 'INR',
          timezone: 'Asia/Kolkata',
        },
      ],
      error: null,
      meta: { request_id: 'r3', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(businessContextService, 'getBusinessContext').mockResolvedValue({
      success: true,
      data: {
        active_organization: {
          id: 'org-1',
          name: 'Org One',
          slug: 'org-one',
          role: 'owner',
          currency_code: 'INR',
          timezone: 'Asia/Kolkata',
        },
        available_restaurants: [{ id: 'rest-1', name: 'Bistro', slug: 'bistro', status: 'active' }],
        available_branches: [],
        permissions_version: 1,
      },
      error: null,
      meta: { request_id: 'r4', timestamp: '2026-01-01T00:00:00Z' },
    });

    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'm-1',
          organization_id: 'org-1',
          restaurant_id: 'rest-1',
          name: 'Main Restaurant Menu',
          slug: 'main-menu',
          description: null,
          menu_type: 'GENERAL',
          status: 'ACTIVE',
          is_default: true,
          display_order: 0,
          timezone: 'UTC',
          published_version_id: null,
          version: 1,
        },
      ],
      error: null,
      meta: { request_id: 'r5', timestamp: '2026-01-01T00:00:00Z' },
    });

    const createSpy = vi.spyOn(menuApi, 'createMenu').mockResolvedValue({
      success: true,
      data: {
        id: 'm-2',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        name: 'Drinks Menu',
        slug: 'drinks-menu',
        description: null,
        menu_type: 'DRINKS',
        status: 'DRAFT',
        is_default: false,
        display_order: 1,
        timezone: 'UTC',
        published_version_id: null,
        version: 1,
      },
      error: null,
      meta: { request_id: 'r6', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <ToastProvider>
            <MenusStudioPage />
          </ToastProvider>
        </OrganizationContextProvider>
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('Main Restaurant Menu')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Open editor for Main Restaurant Menu' }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publish menu Main Restaurant Menu' })).toBeTruthy();

    await user.type(screen.getByLabelText('Menu name'), 'Drinks Menu');
    await user.type(screen.getByLabelText('Slug'), 'drinks-menu');
    await user.click(screen.getByRole('button', { name: 'Create menu' }));

    expect(createSpy).toHaveBeenCalledTimes(1);
  });
});
