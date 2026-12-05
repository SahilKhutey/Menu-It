import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PublicStorefrontClient,
  type PublicStorefrontData,
} from '@/components/public/PublicStorefrontClient';
import { orderingApi } from '@/services/ordering-api';

const storefrontFixture: PublicStorefrontData = {
  public_slug: 'pilot-bistro',
  display_name: 'Pilot Bistro',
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
            name: 'Signature Mains',
            products: [
              {
                id: 'prod-1',
                name: 'Margherita Pizza',
                short_description: 'San Marzano tomato and basil',
                base_price_minor: 34900,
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

describe('PublicStorefrontClient MVP & Accessibility', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('opens product modal, closes on Escape, and updates cart quantity with live announcements', async () => {
    const user = userEvent.setup();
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
              product_name: 'Margherita Pizza',
              quantity: 1,
              final_unit_price_minor: 34900,
              line_subtotal_minor: 34900,
              tax_amount_minor: 0,
              line_total_minor: 34900,
            },
          ],
          totals: {
            subtotal_minor: 34900,
            tax_minor: 0,
            discount_minor: 0,
            grand_total_minor: 34900,
          },
        },
      },
    });
    vi.spyOn(orderingApi, 'updateCartItem').mockResolvedValue({
      data: {
        id: 'cart-1',
        branch_id: 'branch-1',
        currency_code: 'INR',
        cart_status: 'OPEN',
        items: [
          {
            id: 'item-1',
            product_id: 'prod-1',
            product_name: 'Margherita Pizza',
            quantity: 2,
            final_unit_price_minor: 34900,
            line_subtotal_minor: 69800,
            tax_amount_minor: 0,
            line_total_minor: 69800,
          },
        ],
        totals: {
          subtotal_minor: 69800,
          tax_minor: 0,
          discount_minor: 0,
          grand_total_minor: 69800,
        },
      },
    });

    render(<PublicStorefrontClient storefront={storefrontFixture} />);

    // Open product modal via accessible dish button and verify Escape closes it
    await user.click(screen.getByRole('button', { name: 'Margherita Pizza' }));
    expect(screen.getByRole('dialog', { name: 'Margherita Pizza' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Margherita Pizza' })).toBeNull();

    // Re-open product modal, add to cart, and verify live announcement + quantity increment
    await user.click(screen.getByText('Margherita Pizza'));
    await user.click(screen.getByRole('button', { name: 'Add to Order' }));

    expect(await screen.findByRole('dialog', { name: 'Your Order Cart' })).toBeTruthy();
    expect(screen.getByText('Margherita Pizza added to cart.').getAttribute('role')).toBe('status');

    await user.click(screen.getByRole('button', { name: 'Increase quantity of Margherita Pizza' }));
    const updatedNotice = await screen.findByText('Updated Margherita Pizza quantity to 2.');
    expect(updatedNotice.getAttribute('role')).toBe('status');
  });
});
