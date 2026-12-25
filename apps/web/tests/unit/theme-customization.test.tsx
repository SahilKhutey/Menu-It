import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RestaurantBrandingSettingsPage from '@/app/dashboard/restaurants/[restaurantId]/settings/branding/page';
import MenuAppearanceSettingsPage from '@/app/dashboard/restaurants/[restaurantId]/settings/menu-appearance/page';
import { ToastProvider } from '@/providers/ToastProvider';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

vi.mock('next/navigation', () => ({
  useParams: () => ({ restaurantId: 'rest-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/dashboard/restaurants/rest-1/settings/branding',
}));

describe('Phase 04 Theme Customization & Appearance Studio', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('applies curated preset, validates WCAG contrast, and resets branding with confirm dialog', async () => {
    vi.spyOn(restaurantConfigApi, 'getBranding').mockResolvedValue({
      success: true,
      data: {
        id: 'brand-1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        primary_color: '#174A3A',
        secondary_color: '#EA580C',
        accent_color: '#ECFDF5',
        background_color: '#FFFFFF',
        text_color: '#171717',
        font_family: 'Inter',
        border_radius: 'medium',
        theme_preset: 'contemporary',
        theme_settings: {},
        revision: 2,
      },
      error: null,
      meta: { request_id: 'r1', timestamp: '' },
    });
    vi.spyOn(restaurantConfigApi, 'getMenuAppearance').mockResolvedValue({
      success: true,
      data: {
        layout: 'grid',
        columns_mobile: 1,
        columns_tablet: 2,
        columns_desktop: 3,
        show_item_images: true,
        show_item_descriptions: true,
        show_prices: true,
        show_dietary_labels: true,
        show_category_images: false,
        image_ratio: '4:3',
        card_style: 'rounded',
        price_alignment: 'right',
        category_navigation: 'sticky',
      },
      error: null,
      meta: { request_id: 'r2', timestamp: '' },
    });
    vi.spyOn(restaurantConfigApi, 'getProfile').mockResolvedValue({
      success: true,
      data: {
        id: 'prof-1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        display_name: 'Saffron Lounge',
        social_links: {},
        version: 1,
      },
      error: null,
      meta: { request_id: 'r3', timestamp: '' },
    });

    const updateSpy = vi.spyOn(restaurantConfigApi, 'updateBranding').mockResolvedValue({
      success: true,
      data: {
        id: 'brand-1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        theme_preset: 'luxury',
        primary_color: '#7C1D3A',
        theme_settings: {},
        revision: 3,
      },
      error: null,
      meta: { request_id: 'r4', timestamp: '' },
    });
    const validateSpy = vi.spyOn(restaurantConfigApi, 'validateBranding').mockResolvedValue({
      success: true,
      data: {
        valid: true,
        contrast: { ratio: 14.2, passes_aa_normal: true, passes_aa_large: true },
        font_supported: true,
      },
      error: null,
      meta: { request_id: 'r5', timestamp: '' },
    });
    const resetSpy = vi.spyOn(restaurantConfigApi, 'resetBranding').mockResolvedValue({
      success: true,
      data: { reset: true, revision: 4 },
      error: null,
      meta: { request_id: 'r6', timestamp: '' },
    });

    await act(async () => {
      render(
        <ToastProvider>
          <RestaurantBrandingSettingsPage />
        </ToastProvider>,
      );
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Luxury/i }));
    await user.click(screen.getByRole('button', { name: 'Save Branding' }));

    expect(updateSpy).toHaveBeenCalledWith(
      'rest-1',
      expect.objectContaining({
        theme_preset: 'luxury',
        primary_color: '#7C1D3A',
        font_family: 'Playfair Display',
        expected_revision: 2,
      }),
      expect.any(Object),
    );

    await user.click(screen.getByRole('button', { name: 'Validate Contrast' }));
    expect(validateSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/WCAG AA compliant/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Reset to Defaults' }));
    await user.click(screen.getByRole('button', { name: 'Reset branding' }));
    expect(resetSpy).toHaveBeenCalledTimes(1);
  });

  it('updates menu appearance controls and saves full configuration draft', async () => {
    vi.spyOn(restaurantConfigApi, 'getMenuAppearance').mockResolvedValue({
      success: true,
      data: {
        layout: 'grid',
        columns_mobile: 1,
        columns_tablet: 2,
        columns_desktop: 3,
        show_item_images: true,
        show_item_descriptions: true,
        show_prices: true,
        show_dietary_labels: true,
        show_category_images: false,
        image_ratio: '4:3',
        card_style: 'rounded',
        price_alignment: 'right',
        category_navigation: 'sticky',
      },
      error: null,
      meta: { request_id: 'r1', timestamp: '' },
    });
    vi.spyOn(restaurantConfigApi, 'getProfile').mockResolvedValue({
      success: true,
      data: {
        id: 'prof-1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        display_name: 'Saffron Lounge',
        social_links: {},
        version: 1,
      },
      error: null,
      meta: { request_id: 'r2', timestamp: '' },
    });
    vi.spyOn(restaurantConfigApi, 'getBranding').mockResolvedValue({
      success: true,
      data: {
        id: 'b1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        primary_color: '#7C1D3A',
        theme_settings: {},
        revision: 1,
      },
      error: null,
      meta: { request_id: 'r3', timestamp: '' },
    });
    const saveAppearanceSpy = vi
      .spyOn(restaurantConfigApi, 'updateMenuAppearance')
      .mockResolvedValue({
        success: true,
        data: {
          layout: 'editorial',
          columns_mobile: 1,
          columns_tablet: 2,
          columns_desktop: 3,
          show_item_images: true,
          show_item_descriptions: true,
          show_prices: false,
          show_dietary_labels: true,
          show_category_images: false,
          image_ratio: '1:1',
          card_style: 'rounded',
          price_alignment: 'right',
          category_navigation: 'sticky',
        },
        error: null,
        meta: { request_id: 'r4', timestamp: '' },
      });

    await act(async () => {
      render(
        <ToastProvider>
          <MenuAppearanceSettingsPage />
        </ToastProvider>,
      );
    });

    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText('Layout template'), 'editorial');
    await user.selectOptions(screen.getByLabelText('Image ratio'), '1:1');
    await user.click(screen.getByLabelText('Show prices'));
    await user.click(screen.getByRole('button', { name: 'Save appearance draft' }));

    expect(saveAppearanceSpy).toHaveBeenCalledWith(
      'rest-1',
      expect.objectContaining({
        layout: 'editorial',
        image_ratio: '1:1',
        show_prices: false,
      }),
      expect.any(Object),
    );
  });
});
