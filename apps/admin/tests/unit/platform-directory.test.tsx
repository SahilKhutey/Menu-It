import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminAuthProvider } from '@/components/AdminAuthProvider';
import { PlatformDirectoryClient } from '@/components/PlatformDirectoryClient';
import { platformAdminApi } from '@/services/platform-admin-api';

vi.mock('next/navigation', () => ({
  usePathname: () => '/organizations',
}));

describe('PlatformDirectoryClient', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('prompts for platform admin authentication when unauthenticated and loads tenants after login', async () => {
    const user = userEvent.setup();
    vi.spyOn(platformAdminApi, 'refresh').mockRejectedValue(new Error('No active session'));
    vi.spyOn(platformAdminApi, 'login').mockResolvedValue({
      success: true,
      data: {
        access_token: 'adm-tok-1',
        user: { id: 'adm-1', email: 'admin@menuit.dev', display_name: 'Super Admin' },
      },
      error: null,
      meta: { request_id: 'r1', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(platformAdminApi, 'getOverview').mockResolvedValue({ total_tenants: 1 });
    vi.spyOn(platformAdminApi, 'listTenants').mockResolvedValue([
      {
        id: 'org-1',
        name: 'Horizon Hospitality',
        slug: 'horizon',
        status: 'active',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);
    const suspendSpy = vi.spyOn(platformAdminApi, 'suspendTenant').mockResolvedValue({
      success: true,
      data: { id: 'org-1', status: 'suspended' },
      error: null,
      meta: { request_id: 'r2', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AdminAuthProvider>
        <PlatformDirectoryClient
          kind="organizations"
          title="Organization Directory"
          sectionTitle="Platform Tenant Governance"
          unauthDescription="Sign in to view organizations."
        />
      </AdminAuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('Platform Admin Authentication Required')).toBeTruthy();

    await user.type(screen.getByLabelText('Platform Admin Email'), 'admin@menuit.dev');
    await user.type(screen.getByLabelText('Password'), 'AdminSecret123!');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(screen.getByText('Horizon Hospitality')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Suspend organization Horizon Hospitality' }));
    expect(suspendSpy).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Suspend Organization' }));
    expect(suspendSpy).toHaveBeenCalledWith('adm-tok-1', 'org-1', 'Administrative review');
    expect(screen.getByText('Suspended organization Horizon Hospitality.')).toBeTruthy();
  });

  it('renders restaurant and branch directories when authenticated session refreshes', async () => {
    vi.spyOn(platformAdminApi, 'refresh').mockResolvedValue({
      success: true,
      data: { access_token: 'adm-tok-2' },
      error: null,
      meta: { request_id: 'r3', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(platformAdminApi, 'listRestaurants').mockResolvedValue([
      {
        id: 'rest-1',
        organization_id: 'org-1',
        name: 'Pilot Bistro',
        slug: 'pilot-bistro',
        cuisine_type: 'Coastal Indian',
        timezone: 'Asia/Kolkata',
        status: 'active',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.spyOn(platformAdminApi, 'listBranches').mockResolvedValue([
      {
        id: 'br-1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        name: 'Indiranagar Lounge',
        slug: 'indiranagar',
        city: 'Bengaluru',
        country_code: 'IN',
        timezone: 'Asia/Kolkata',
        status: 'active',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]);

    render(
      <AdminAuthProvider>
        <PlatformDirectoryClient
          kind="restaurants"
          title="Restaurant Directory"
          sectionTitle="Registered Restaurant Brands"
          unauthDescription="Sign in to view restaurants."
        />
      </AdminAuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('Pilot Bistro')).toBeTruthy();
    expect(screen.getByText(/Coastal Indian/)).toBeTruthy();

    cleanup();

    render(
      <AdminAuthProvider>
        <PlatformDirectoryClient
          kind="branches"
          title="Branch Directory"
          sectionTitle="Physical Locations Overview"
          unauthDescription="Sign in to view branches."
        />
      </AdminAuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('Indiranagar Lounge')).toBeTruthy();
    expect(screen.getByText(/Bengaluru/)).toBeTruthy();
  });
});
