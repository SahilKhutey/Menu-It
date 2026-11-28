import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OrganizationSwitcher } from '@/components/shell/OrganizationSwitcher';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';

function SwitcherHarness() {
  const {
    activeOrganization,
    selectedRestaurantId,
    setSelectedRestaurantId,
    availableRestaurants,
  } = useActiveOrganization();

  return (
    <div>
      <OrganizationSwitcher />
      <span data-testid="active-org">{activeOrganization?.name ?? 'none'}</span>
      <span data-testid="selected-rest">{selectedRestaurantId ?? 'none'}</span>
      <span data-testid="rest-count">{availableRestaurants.length}</span>
      <button type="button" onClick={() => setSelectedRestaurantId('r-1')}>
        Select R1
      </button>
    </div>
  );
}

describe('P03-09 Organization Switcher & Context', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('switches active organization and clears subordinate restaurant selection', async () => {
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
          id: 'org-a',
          name: 'Org Alpha',
          slug: 'org-alpha',
          role: 'owner',
          currency_code: 'USD',
          timezone: 'UTC',
        },
        {
          id: 'org-b',
          name: 'Org Beta',
          slug: 'org-beta',
          role: 'admin',
          currency_code: 'EUR',
          timezone: 'UTC',
        },
      ],
      error: null,
      meta: { request_id: 'r3', timestamp: '2026-01-01T00:00:00Z' },
    });

    vi.spyOn(businessContextService, 'getBusinessContext').mockResolvedValue({
      success: true,
      data: {
        active_organization: {
          id: 'org-a',
          name: 'Org Alpha',
          slug: 'org-alpha',
          role: 'owner',
          currency_code: 'USD',
          timezone: 'UTC',
        },
        available_restaurants: [{ id: 'r-1', name: 'Bistro A', slug: 'bistro-a', status: 'active' }],
        available_branches: [],
        permissions_version: 1,
      },
      error: null,
      meta: { request_id: 'r4', timestamp: '2026-01-01T00:00:00Z' },
    });

    vi.spyOn(businessContextService, 'switchActiveOrganization').mockResolvedValue({
      success: true,
      data: {
        active_organization: {
          id: 'org-b',
          name: 'Org Beta',
          slug: 'org-beta',
          role: 'admin',
          currency_code: 'EUR',
          timezone: 'UTC',
        },
        available_restaurants: [
          { id: 'r-2', name: 'Cafe B', slug: 'cafe-b', status: 'active' },
          { id: 'r-3', name: 'Grill B', slug: 'grill-b', status: 'active' },
        ],
        available_branches: [],
        permissions_version: 1,
      },
      error: null,
      meta: { request_id: 'r5', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <SwitcherHarness />
        </OrganizationContextProvider>
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('active-org').textContent).toBe('Org Alpha');

    await user.click(screen.getByRole('button', { name: 'Select R1' }));
    expect(screen.getByTestId('selected-rest').textContent).toBe('r-1');

    const select = screen.getByLabelText('Active organization');
    await user.selectOptions(select, 'org-b');

    expect(screen.getByTestId('active-org').textContent).toBe('Org Beta');
    expect(screen.getByTestId('selected-rest').textContent).toBe('none');
    expect(screen.getByTestId('rest-count').textContent).toBe('2');
  });
});
