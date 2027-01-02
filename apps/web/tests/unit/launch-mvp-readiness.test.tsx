import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import QRCodesStudioPage from '@/app/(dashboard)/publishing/qr-codes/page';
import {
  PublicStorefrontClient,
  type PublicStorefrontData,
} from '@/components/public/PublicStorefrontClient';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import { orderingApi } from '@/services/ordering-api';
import { publishingApi } from '@/services/publishing-api';

const baseStorefront: PublicStorefrontData = {
  public_slug: 'launch-bistro',
  display_name: 'Launch Bistro',
  currency_code: 'INR',
  branches: [{ id: 'branch-1', name: 'Main Branch', slug: 'main-branch', city: 'Bengaluru' }],
  active_branch: { id: 'branch-1', name: 'Main Branch', slug: 'main-branch', city: 'Bengaluru' },
  menus: [
    {
      version_id: 'ver-1',
      version_number: 1,
      menu_id: 'menu-1',
      snapshot: {
        id: 'menu-1',
        name: 'All Day Menu',
        categories: [
          {
            id: 'cat-1',
            name: 'Mains',
            products: [
              {
                id: 'prod-1',
                name: 'Paneer Tikka Roll',
                short_description: 'Char-grilled paneer wrap',
                base_price_minor: 24900,
                currency_code: 'INR',
                available: true,
                dietary_tags: ['VEGETARIAN'],
              },
            ],
          },
        ],
      },
    },
  ],
};

function seedCartMocks() {
  vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
  vi.spyOn(orderingApi, 'createCart').mockResolvedValue({
    data: {
      cart_id: 'cart-1',
      branch_id: 'branch-1',
      currency_code: 'INR',
      guest_token: 'guest-1',
    },
  });
  vi.spyOn(orderingApi, 'addCartItem').mockResolvedValue({
    data: {
      added_item_id: 'item-1',
      cart: {
        id: 'cart-1',
        branch_id: 'branch-1',
        currency_code: 'INR',
        cart_status: 'OPEN',
        items: [
          {
            id: 'item-1',
            product_id: 'prod-1',
            product_name: 'Paneer Tikka Roll',
            quantity: 1,
            final_unit_price_minor: 24900,
            line_subtotal_minor: 24900,
            tax_amount_minor: 0,
            line_total_minor: 24900,
          },
        ],
        totals: {
          subtotal_minor: 24900,
          tax_minor: 0,
          discount_minor: 0,
          grand_total_minor: 24900,
        },
      },
    },
  });
}

describe('Launch MVP Readiness — Payments & Bulk QR Studio', () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('hides Razorpay option when online payments are disabled on the storefront', async () => {
    seedCartMocks();
    const user = userEvent.setup();

    render(
      <PublicStorefrontClient
        storefront={{
          ...baseStorefront,
          payment_options: {
            cash_enabled: true,
            online_payments_enabled: false,
            payment_gateway_mode: 'disabled',
            online_provider: null,
          },
        }}
      />,
    );

    await user.click(screen.getByText('Paneer Tikka Roll'));
    await user.click(screen.getByRole('button', { name: /add to order/i }));
    await screen.findByRole('dialog', { name: 'Your Order Cart' });

    expect(screen.queryByRole('option', { name: /razorpay/i })).toBeNull();
    expect(screen.getByText(/Pay at restaurant \(Cash \/ UPI accepted by staff/i)).toBeTruthy();
  });

  it('labels Razorpay as Test Mode when gateway mode is sandbox', async () => {
    seedCartMocks();
    const user = userEvent.setup();

    render(
      <PublicStorefrontClient
        storefront={{
          ...baseStorefront,
          payment_options: {
            cash_enabled: true,
            online_payments_enabled: true,
            payment_gateway_mode: 'sandbox',
            online_provider: 'razorpay',
          },
        }}
      />,
    );

    await user.click(screen.getByText('Paneer Tikka Roll'));
    await user.click(screen.getByRole('button', { name: /add to order/i }));
    await screen.findByRole('dialog', { name: 'Your Order Cart' });

    expect(screen.getByRole('option', { name: 'Pay online (Razorpay — Test Mode)' })).toBeTruthy();
  });

  it('bulk-generates table QRs and renders multi-card printable sheet', async () => {
    vi.spyOn(authService, 'refresh').mockResolvedValue({
      success: true,
      data: { access_token: 'tok-qr-bulk', token_type: 'Bearer', expires_in: 900 },
      error: null,
      meta: { request_id: 'r1', timestamp: '2026-01-01T00:00:00Z' },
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
      meta: { request_id: 'r2', timestamp: '2026-01-01T00:00:00Z' },
    });
    vi.spyOn(businessContextService, 'listMyOrganizations').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'org-1',
          name: 'Launch Group',
          slug: 'launch-group',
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
          name: 'Launch Group',
          slug: 'launch-group',
          role: 'owner',
          currency_code: 'INR',
          timezone: 'Asia/Kolkata',
        },
        available_restaurants: [
          { id: 'rest-1', name: 'Launch Bistro', slug: 'launch-bistro', status: 'active' },
        ],
        available_branches: [
          {
            id: 'br-1',
            restaurant_id: 'rest-1',
            name: 'Main Floor',
            slug: 'main-floor',
            status: 'active',
            timezone: 'Asia/Kolkata',
          },
        ],
        permissions_version: 1,
      },
      error: null,
      meta: { request_id: 'r4', timestamp: '2026-01-01T00:00:00Z' },
    });

    const qrs = [
      {
        id: 'qr-t1',
        restaurant_id: 'rest-1',
        branch_id: 'br-1',
        code: 'c1',
        label: 'Table T-01',
        target_type: 'table',
        table_number: 'T-01',
        target_url: 'http://localhost:3000/r/launch-bistro?table=T-01',
        scan_count: 0,
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
      {
        id: 'qr-t2',
        restaurant_id: 'rest-1',
        branch_id: 'br-1',
        code: 'c2',
        label: 'Table T-02',
        target_type: 'table',
        table_number: 'T-02',
        target_url: 'http://localhost:3000/r/launch-bistro?table=T-02',
        scan_count: 0,
        is_active: true,
        created_at: '2026-01-01T00:00:00Z',
      },
    ];
    vi.spyOn(publishingApi, 'listQrCodes').mockResolvedValue({ data: qrs });
    const bulkSpy = vi
      .spyOn(publishingApi, 'bulkCreateQrCodes')
      .mockResolvedValue({ data: { created: qrs, skipped: [] } });
    vi.spyOn(publishingApi, 'fetchQrSvg').mockResolvedValue('<svg viewBox="0 0 10 10"></svg>');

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
    await user.click(screen.getByRole('button', { name: 'Generate Range' }));
    expect(bulkSpy).toHaveBeenCalledWith(
      'tok-qr-bulk',
      'org-1',
      'rest-1',
      expect.objectContaining({
        mode: 'range',
        branch_id: 'br-1',
        prefix: 'T-',
        start_number: 1,
        end_number: 10,
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Print All Active Cards' }));
    expect(screen.getByTestId('printable-qr-sheet')).toBeTruthy();
    expect(screen.getByText('Printable Table-Tent Sheet (2 cards)')).toBeTruthy();
  });
});
