import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AccountSecurityPage from '@/app/(dashboard)/settings/profile/security/page';
import OrganizationMembersPage from '@/app/dashboard/organizations/[organizationId]/members/page';
import { AuthProvider } from '@/providers/AuthProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import * as orgApi from '@/services/org-api';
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
});
