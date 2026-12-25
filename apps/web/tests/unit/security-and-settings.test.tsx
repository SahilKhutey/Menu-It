import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountSecurityPage from '@/app/(dashboard)/settings/profile/security/page';
import RolesManagementPage from '@/app/(dashboard)/settings/roles/page';
import OrganizationMembersPage from '@/app/dashboard/organizations/[organizationId]/members/page';
import PlatformAdminPage from '@/app/platform-admin/page';
import { analyticsAdminApi } from '@/lib/api/analytics-admin';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import * as orgApi from '@/services/org-api';
import { roleService } from '@/services/role.service';
import { securityService } from '@/services/security.service';
import { sessionService } from '@/services/session.service';

vi.mock('next/navigation', () => ({
  useParams: () => ({ organizationId: 'org-1' }),
}));

describe('Security & Organization Members Hardening', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('exposes contextual revoke labels and surfaces session revocation failures', async () => {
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
    vi.spyOn(sessionService, 'listSessions').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'sess-1',
          ip_address: '127.0.0.1',
          user_agent: 'Firefox on Windows',
          last_activity_at: '2026-01-01T00:00:00Z',
          expires_at: '2026-01-02T00:00:00Z',
        },
      ],
      error: null,
      meta: { request_id: 'r3', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(securityService, 'listEvents').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 'r4', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(sessionService, 'revokeSession').mockRejectedValue(
      new Error('Cannot revoke active session'),
    );

    render(
      <AuthProvider>
        <ToastProvider>
          <AccountSecurityPage />
        </ToastProvider>
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    const revokeBtn = screen.getByRole('button', {
      name: 'Revoke session Firefox on Windows',
    });
    expect(revokeBtn).toBeTruthy();

    await user.click(revokeBtn);
    await user.click(screen.getByRole('button', { name: 'Revoke session' }));

    expect(screen.getByRole('alert').textContent).toContain('Cannot revoke active session');
  });

  it('surfaces organization members load errors and labels the role selector', async () => {
    vi.spyOn(orgApi, 'listOrgMembers').mockRejectedValue(
      new Error('Organization access denied'),
    );
    vi.spyOn(orgApi, 'listOrgInvitations').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 'r5', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(<OrganizationMembersPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByLabelText('Member role')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Organization access denied');
  });

  it('exposes contextual tenant labels and error alerts on PlatformAdminPage', async () => {
    const user = userEvent.setup();

    vi.spyOn(analyticsAdminApi, 'getPlatformOverview').mockResolvedValue({
      total_tenants: 1,
      active_tenants: 1,
      active_subscriptions: 1,
      open_incidents: 0,
    });
    vi.spyOn(analyticsAdminApi, 'listPlatformTenants').mockResolvedValue([
      { id: 't-1', name: 'Alpha Group', slug: 'alpha-group', status: 'active' },
    ]);
    vi.spyOn(analyticsAdminApi, 'listIncidents').mockResolvedValue([]);
    vi.spyOn(analyticsAdminApi, 'listPlatformAudit').mockResolvedValue([]);
    vi.spyOn(analyticsAdminApi, 'getPlatformSubscriptions').mockResolvedValue({
      mrr_minor_by_currency: { INR: 99900 },
    });
    vi.spyOn(analyticsAdminApi, 'suspendTenant').mockRejectedValue(
      new Error('Insufficient platform role'),
    );

    render(<PlatformAdminPage />);

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    const suspendBtn = screen.getByRole('button', { name: 'Suspend tenant Alpha Group' });
    expect(suspendBtn).toBeTruthy();

    await user.click(suspendBtn);

    expect(screen.getByRole('alert').textContent).toContain('Insufficient platform role');
  });

  it('auto-selects active organization and loads roles on RolesManagementPage', async () => {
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
        available_restaurants: [],
        available_branches: [],
        permissions_version: 1,
      },
      error: null,
      meta: { request_id: 'r4', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(roleService, 'listRoles').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'role-1',
          name: 'Shift Lead',
          slug: 'shift_lead',
          description: null,
          scope_type: 'branch',
          is_system: false,
          organization_id: 'org-1',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
        },
      ],
      error: null,
      meta: { request_id: 'r5', timestamp: '2026-01-01T00:00:00Z' },
    });

    render(
      <AuthProvider>
        <OrganizationContextProvider>
          <ToastProvider>
            <RolesManagementPage />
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

    expect(screen.getByLabelText('Organization')).toBeTruthy();
    expect(screen.getByText('Shift Lead')).toBeTruthy();
  });
});
