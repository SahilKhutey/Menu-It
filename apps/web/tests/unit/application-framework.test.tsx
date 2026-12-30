import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CommandPalette,
  ErrorBoundary,
  NetworkStatusBanner,
  PermissionGuard,
} from '@/components/framework';
import {
  apiRequest,
  clearApiAuthContext,
  registerApiAuthContext,
} from '@/services/api-client';
import { kitchenApi } from '@/services/kitchen-api';
import { notificationsApi } from '@/services/notifications-api';
import { orderingApi } from '@/services/ordering-api';
import { paymentsApi } from '@/services/payments-api';
import { tableOpsApi } from '@/services/table-ops-api';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => '/dashboard',
}));

vi.mock('@/hooks/usePermissions', () => ({
  usePermissions: () => ({
    hasPermission: (perm: string) => perm === 'menus:read',
  }),
}));

function BrokenView({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error('Boom in module');
  }
  return <div>Recovered view</div>;
}

describe('Application Framework', () => {
  afterEach(() => {
    cleanup();
    clearApiAuthContext();
    pushMock.mockReset();
    vi.restoreAllMocks();
  });

  it('attaches X-Request-ID and auto-attaches X-Organization-ID for /table-operations/ routes', async () => {
    registerApiAuthContext({
      getToken: () => 'tok-fw-1',
      getOrganizationId: () => 'org-fw-1',
    });

    const fetchSpy = vi.spyOn(window, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          success: true,
          data: { floors: [], tables: [] },
          error: null,
          meta: { request_id: 'req-1', timestamp: '2026-01-01T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await apiRequest('/table-operations/branches/br-1/live');

    const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['X-Request-ID']).toBeTruthy();
    expect(headers['Authorization']).toBe('Bearer tok-fw-1');
    expect(headers['X-Organization-ID']).toBe('org-fw-1');
  });

  it('routes unified service clients through apiRequest with X-Request-ID', async () => {
    const fetchSpy = vi.spyOn(window, 'fetch').mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: [],
            error: null,
            meta: { request_id: 'req-svc', timestamp: '2026-01-01T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    );

    await kitchenApi.listStations('tok', 'org-1', 'br-1');
    await paymentsApi.listPayments('tok', 'org-1');
    await tableOpsApi.listFloors('tok', 'org-1', 'br-1');
    await notificationsApi.list('tok', 'org-1');
    await orderingApi.createCart('br-1');

    expect(fetchSpy).toHaveBeenCalledTimes(5);
    for (const call of fetchSpy.mock.calls) {
      const headers = call[1]?.headers as Record<string, string>;
      expect(headers['X-Request-ID']).toBeTruthy();
    }
    const cartHeaders = fetchSpy.mock.calls[4]?.[1]?.headers as Record<string, string>;
    expect(cartHeaders['Authorization']).toBeUndefined();
  });

  it('ErrorBoundary catches render failures and recovers cleanly', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const user = userEvent.setup();
    const { rerender } = render(
      <ErrorBoundary>
        <BrokenView shouldThrow />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Boom in module')).toBeTruthy();
    rerender(
      <ErrorBoundary>
        <BrokenView shouldThrow={false} />
      </ErrorBoundary>,
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Recovered view')).toBeTruthy();
  });

  it('NetworkStatusBanner surfaces offline and reconnect notices', () => {
    render(<NetworkStatusBanner />);
    expect(screen.queryByTestId('network-status-banner')).toBeNull();

    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(screen.getByTestId('network-status-banner').textContent).toMatch(/offline/i);

    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(screen.getByTestId('network-status-banner').textContent).toMatch(/back online/i);
  });

  it('CommandPalette filters routes, navigates on Enter, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<CommandPalette open onClose={onClose} />);

    const search = screen.getByRole('searchbox', { name: 'Jump to page or module' });
    await user.type(search, 'kitchen display');
    await user.keyboard('{Enter}');

    expect(pushMock).toHaveBeenCalledWith('/kitchen');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('PermissionGuard allows permitted actions and blocks missing permissions', () => {
    render(
      <div>
        <PermissionGuard permission="menus:read">
          <span>Menu content allowed</span>
        </PermissionGuard>
        <PermissionGuard permission="billing:manage">
          <span>Secret billing controls</span>
        </PermissionGuard>
      </div>,
    );

    expect(screen.getByText('Menu content allowed')).toBeTruthy();
    expect(screen.queryByText('Secret billing controls')).toBeNull();
    expect(screen.getByText('Insufficient permissions')).toBeTruthy();
  });
});
