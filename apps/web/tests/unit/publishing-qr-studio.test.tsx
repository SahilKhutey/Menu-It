import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import QRCodesStudioPage from '@/app/(dashboard)/publishing/qr-codes/page';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import { publishingApi } from '@/services/publishing-api';

function mockWorkspaceWithBranch() {
  vi.spyOn(authService, 'refresh').mockResolvedValue({
    success: true,
    data: { access_token: 'tok-qr-1', token_type: 'Bearer', expires_in: 900 },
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
      available_restaurants: [{ id: 'rest-1', name: 'Bistro HQ', slug: 'bistro-hq', status: 'active' }],
      available_branches: [
        {
          id: 'br-1',
          restaurant_id: 'rest-1',
          name: 'Rooftop Patio',
          slug: 'rooftop',
          status: 'active',
          timezone: 'Asia/Kolkata',
        },
      ],
      permissions_version: 1,
    },
    error: null,
    meta: { request_id: 'r0d', timestamp: '2026-01-01T00:00:00Z' },
  });
}

describe('Phase 05 Publishing & QR Studio', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('creates branch QR code, previews printable SVG card, and confirms deletion via dialog', async () => {
    mockWorkspaceWithBranch();

    const qrItem = {
      id: 'qr-1',
      restaurant_id: 'rest-1',
      label: 'Rooftop Entrance',
      code: 'abc123',
      target_type: 'branch',
      target_url: 'http://localhost:3000/r/bistro-hq?branch=rooftop',
      branch_id: 'br-1',
      table_number: null,
      is_active: true,
      scan_count: 3,
      created_at: '2026-01-01T00:00:00Z',
    };

    vi.spyOn(publishingApi, 'listQrCodes').mockResolvedValue({ data: [qrItem] });
    const createSpy = vi.spyOn(publishingApi, 'createQrCode').mockResolvedValue({ data: qrItem });
    const svgSpy = vi
      .spyOn(publishingApi, 'fetchQrSvg')
      .mockResolvedValue('<svg viewBox="0 0 10 10"></svg>');
    const delSpy = vi
      .spyOn(publishingApi, 'deleteQrCode')
      .mockResolvedValue({ data: { deleted: true } });

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <OrganizationContextProvider>
              <QRCodesStudioPage />
            </OrganizationContextProvider>
          </AuthProvider>
        </ToastProvider>,
      );
    });

    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Label'), 'Main Patio');
    await user.selectOptions(screen.getByLabelText('Target Type'), 'branch');
    await user.click(screen.getByRole('button', { name: 'Generate QR' }));

    expect(createSpy).toHaveBeenCalledWith(
      'tok-qr-1',
      'org-1',
      'rest-1',
      expect.objectContaining({
        label: 'Main Patio',
        target_type: 'branch',
        branch_id: 'br-1',
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Preview SVG for QR code Rooftop Entrance' }));
    expect(svgSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('printable-qr-card')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Delete QR code Rooftop Entrance' }));
    await user.click(screen.getByRole('button', { name: 'Delete QR code' }));
    expect(delSpy).toHaveBeenCalledWith('tok-qr-1', 'org-1', 'rest-1', 'qr-1');
  });
});
