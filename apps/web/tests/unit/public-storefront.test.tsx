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
    window.sessionStorage.clear();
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

  it('selects variants, add-ons, quantity, notes, and submits DINE_IN table checkout', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    vi.spyOn(orderingApi, 'createCart').mockResolvedValue({
      data: {
        cart_id: 'cart-2',
        branch_id: 'branch-1',
        currency_code: 'INR',
        guest_token: 'guest-2',
      },
    });
    const addSpy = vi.spyOn(orderingApi, 'addCartItem').mockResolvedValue({
      data: {
        added_item_id: 'item-2',
        cart: {
          id: 'cart-2',
          branch_id: 'branch-1',
          currency_code: 'INR',
          cart_status: 'OPEN',
          items: [
            {
              id: 'item-2',
              product_id: 'prod-custom',
              product_name: 'Artisan Pizza',
              quantity: 2,
              special_instructions: 'Extra crispy crust',
              final_unit_price_minor: 45000,
              line_subtotal_minor: 90000,
              tax_amount_minor: 0,
              line_total_minor: 90000,
            },
          ],
          totals: {
            subtotal_minor: 90000,
            tax_minor: 0,
            discount_minor: 0,
            grand_total_minor: 90000,
          },
        },
      },
    });
    const submitSpy = vi.spyOn(orderingApi, 'submitCheckout').mockResolvedValue({
      data: {
        order_id: 'ord-99',
        order_number: 'ORD-099',
        tracking_token: 'trk-99',
        grand_total_minor: 90000,
        currency_code: 'INR',
      },
    });

    const customStorefront: PublicStorefrontData = {
      ...storefrontFixture,
      enabled_services: ['DINE_IN', 'TAKEAWAY'],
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
                    id: 'prod-custom',
                    name: 'Artisan Pizza',
                    base_price_minor: 30000,
                    currency_code: 'INR',
                    available: true,
                    variant_groups: [
                      {
                        id: 'vg-size',
                        name: 'Size',
                        selection_type: 'single',
                        is_required: true,
                        options: [
                          { id: 'v-reg', name: 'Regular', price_adjustment_minor: 0 },
                          { id: 'v-lrg', name: 'Large', price_adjustment_minor: 10000 },
                        ],
                      },
                    ],
                    addon_groups: [
                      {
                        id: 'ag-top',
                        name: 'Toppings',
                        selection_type: 'multiple',
                        max_selections: 2,
                        options: [{ id: 'a-cheese', name: 'Extra Cheese', price_minor: 5000 }],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      ],
    };

    render(
      <PublicStorefrontClient
        storefront={customStorefront}
        tableNumber="T-04"
        tableId="tbl-4"
        diningSessionId="sess-4"
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Artisan Pizza' }));
    await user.click(screen.getByRole('radio', { name: /Large/i }));
    await user.click(screen.getByRole('checkbox', { name: /Extra Cheese/i }));
    await user.type(screen.getByLabelText('Special instructions (optional)'), 'Extra crispy crust');
    await user.click(screen.getByRole('button', { name: 'Increase quantity for Artisan Pizza' }));

    await user.click(screen.getByRole('button', { name: 'Add to Order' }));

    expect(addSpy).toHaveBeenCalledWith('cart-2', 'guest-2', {
      product_id: 'prod-custom',
      quantity: 2,
      variant_option_ids: ['v-lrg'],
      addon_selections: [{ addon_id: 'a-cheese', quantity: 1 }],
      special_instructions: 'Extra crispy crust',
    });

    expect(await screen.findByText('Note: Extra crispy crust')).toBeTruthy();
    await user.type(screen.getByLabelText('Guest name for table service'), 'Rohan');
    await user.type(screen.getByLabelText('Order notes (optional)'), 'Bring chili flakes');
    await user.click(screen.getByRole('button', { name: 'Place Dine-In Order' }));

    expect(submitSpy).toHaveBeenCalledWith(expect.any(String), 'guest-2', {
      cart_id: 'cart-2',
      order_type: 'DINE_IN',
      customer_name: 'Rohan',
      customer_notes: 'Bring chili flakes',
      table_id: 'tbl-4',
      dining_session_id: 'sess-4',
    });
  });

  it('renders backend dietary_attributes, object allergens, layout, and RTL localization cleanly', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));

    const backendSchemaFixture: PublicStorefrontData = {
      public_slug: 'mezze-house',
      display_name: 'Mezze House',
      branding: {
        logo_url: '/api/v1/files/logo-1/content?variant=display',
        cover_image_url: '/api/v1/files/cover-1/content?variant=display',
      },
      appearance: {
        layout: 'editorial',
        show_item_descriptions: true,
        show_item_images: true,
        show_prices: true,
        show_dietary_labels: true,
      },
      localization: {
        locale: 'ar-AE',
        currency: 'AED',
        direction: 'rtl',
      },
      menus: [
        {
          version_id: 'ver-2',
          version_number: 1,
          menu_id: 'menu-2',
          snapshot: {
            id: 'menu-2',
            name: 'Evening Mezze',
            categories: [
              {
                id: 'cat-2',
                name: 'Starters',
                products: [
                  {
                    id: 'prod-hummus',
                    name: 'Truffle Hummus',
                    short_description: 'Chickpea puree with sesame tahini',
                    base_price_minor: 3500,
                    currency_code: 'AED',
                    available: true,
                    image_url: '/api/v1/files/dish-1/content?variant=display',
                    thumbnail_url: '/api/v1/files/dish-1/content?variant=thumb',
                    alt_text: 'Plated Truffle Hummus',
                    dietary_attributes: ['VEGAN'],
                    allergens: [{ label: 'Sesame' }, { name: 'Garlic' }],
                  },
                ],
              },
            ],
          },
        },
      ],
    };

    const { container } = render(<PublicStorefrontClient storefront={backendSchemaFixture} />);
    const root = container.querySelector('.restaurant-theme');
    expect(root?.getAttribute('dir')).toBe('rtl');
    expect(screen.getByAltText('Mezze House logo').getAttribute('src')).toContain(
      '/api/v1/files/logo-1/content?variant=display',
    );
    expect(screen.getByAltText('Mezze House cover').getAttribute('src')).toContain(
      '/api/v1/files/cover-1/content?variant=display',
    );
    expect(screen.getByAltText('Plated Truffle Hummus').getAttribute('src')).toContain(
      '/api/v1/files/dish-1/content?variant=thumb',
    );
    expect(screen.queryByText('EDITORIAL')).toBeNull();
    expect(screen.getAllByText('VEGAN').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Chickpea puree with sesame tahini')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Truffle Hummus' }));
    expect(screen.getByText('Sesame, Garlic')).toBeTruthy();
  });

  it('supports category_navigation tabs mode, backend allergen_code formatting, and show_prices false', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 204 }));
    const tabbedStorefront: PublicStorefrontData = {
      ...storefrontFixture,
      branding: {
        ...storefrontFixture.branding,
        border_radius: 'large',
        secondary_color: '#1E293B',
      },
      appearance: {
        layout: 'category_tabs',
        category_navigation: 'tabs',
        card_style: 'elevated',
        show_prices: false,
        show_dietary_labels: true,
      },
      menus: [
        {
          version_id: 'v-tabs',
          version_number: 1,
          menu_id: 'menu-tabs',
          snapshot: {
            id: 'menu-tabs',
            name: 'All Day',
            categories: [
              {
                id: 'cat-starters',
                name: 'Starters',
                products: [
                  {
                    id: 'p-1',
                    name: 'Malai Paneer',
                    base_price_minor: 28000,
                    currency_code: 'INR',
                    available: true,
                    dietary_attributes: ['VEGETARIAN'],
                    allergens: [{ allergen_code: 'DAIRY', declaration: 'contains' }],
                  },
                ],
              },
              {
                id: 'cat-desserts',
                name: 'Desserts',
                products: [
                  {
                    id: 'p-2',
                    name: 'Gulab Jamun',
                    base_price_minor: 16000,
                    currency_code: 'INR',
                    available: true,
                    dietary_attributes: ['VEGETARIAN'],
                  },
                ],
              },
            ],
          },
        },
      ],
    };

    render(<PublicStorefrontClient storefront={tabbedStorefront} />);
    expect(screen.getByText('Malai Paneer')).toBeTruthy();
    expect(screen.queryByText('Gulab Jamun')).toBeNull();
    expect(screen.queryByText(/280/)).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Malai Paneer' }));
    expect(screen.getByText('DAIRY (contains)')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));

    await user.click(screen.getByRole('button', { name: 'Desserts' }));
    expect(screen.getByText('Gulab Jamun')).toBeTruthy();
    expect(screen.queryByText('Malai Paneer')).toBeNull();
  });
});
