import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { LivePreviewPanel } from '@/components/restaurant-settings/LivePreviewPanel';
import type { MenuAppearanceDTO } from '@/services/restaurant-config-api';

const BASE_APPEARANCE: MenuAppearanceDTO = {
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
};

describe('P04-06 & P04-10 Restaurant Studio LivePreviewPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('switches device breakpoints and light/dark preview themes', async () => {
    const user = userEvent.setup();
    render(
      <LivePreviewPanel
        restaurantName="The Green Table"
        description="Fresh ingredients."
        appearance={BASE_APPEARANCE}
      />,
    );

    const canvas = screen.getByTestId('preview-canvas');
    expect(canvas.getAttribute('data-device')).toBe('desktop');
    expect(canvas.getAttribute('data-theme')).toBe('light');
    expect(screen.getByText('The Green Table')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'mobile' }));
    expect(canvas.getAttribute('data-device')).toBe('mobile');

    await user.click(screen.getByRole('button', { name: /Theme: light/i }));
    expect(canvas.getAttribute('data-theme')).toBe('dark');
  });
});
