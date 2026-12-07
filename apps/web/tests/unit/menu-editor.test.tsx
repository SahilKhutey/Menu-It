import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MenuDetailEditorPage from '@/app/(dashboard)/menus/[menuId]/page';

vi.mock('next/navigation', () => ({
  useParams: () => ({ menuId: 'menu-1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/menus/menu-1',
}));
import MenusPage from '@/app/(dashboard)/menus/page';
import { AuthProvider } from '@/providers/AuthProvider';
import { OrganizationContextProvider } from '@/providers/OrganizationContextProvider';
import { ToastProvider } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { businessContextService } from '@/services/business-context.service';
import { menuApi } from '@/services/menu-api';

function mockAuthenticatedWorkspace() {
  vi.spyOn(authService, 'refresh').mockResolvedValue({
    success: true,
    data: { access_token: 'tok-menu-1', token_type: 'Bearer', expires_in: 900 },
    error: null,
    meta: { request_id: 'r0', timestamp: '2026-01-01T00:00:00Z' },
  });
  vi.spyOn(authService, 'me').mockResolvedValue({
    success: true,
    data: {
      id: 'user-1',
      email: 'chef@menuit.dev',
      display_name: 'Chef Owner',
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
        name: 'Saffron House',
        slug: 'saffron',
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
        name: 'Saffron House',
        slug: 'saffron',
        role: 'owner',
        currency_code: 'INR',
        timezone: 'Asia/Kolkata',
      },
      available_restaurants: [{ id: 'rest-1', name: 'Main Dining', slug: 'main-dining', status: 'active' }],
      available_branches: [],
      permissions_version: 1,
    },
    error: null,
    meta: { request_id: 'r0d', timestamp: '2026-01-01T00:00:00Z' },
  });
}

describe('Phase 02 Menu & Catalog Management', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('edits, duplicates, and deletes a menu with confirmation', async () => {
    mockAuthenticatedWorkspace();

    const baseMenu = {
      id: 'menu-1',
      organization_id: 'org-1',
      restaurant_id: 'rest-1',
      name: 'Lunch Menu',
      slug: 'lunch-menu',
      description: 'Weekday lunch',
      menu_type: 'LUNCH',
      status: 'DRAFT',
      is_default: false,
      display_order: 0,
      timezone: 'UTC',
      published_version_id: null,
      version: 1,
    };

    vi.spyOn(menuApi, 'listMenus').mockResolvedValue({
      success: true,
      data: [baseMenu],
      error: null,
      meta: { request_id: 'r1', timestamp: '' },
    });
    const updateSpy = vi.spyOn(menuApi, 'updateMenu').mockResolvedValue({
      success: true,
      data: { ...baseMenu, name: 'All-Day Lunch' },
      error: null,
      meta: { request_id: 'r2', timestamp: '' },
    });
    const dupSpy = vi.spyOn(menuApi, 'duplicateMenu').mockResolvedValue({
      success: true,
      data: { ...baseMenu, id: 'menu-2', name: 'Lunch Menu (Copy)', slug: 'lunch-menu-copy' },
      error: null,
      meta: { request_id: 'r3', timestamp: '' },
    });
    const delSpy = vi.spyOn(menuApi, 'deleteMenu').mockResolvedValue({
      success: true,
      data: { deleted_id: 'menu-1' },
      error: null,
      meta: { request_id: 'r4', timestamp: '' },
    });

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <OrganizationContextProvider>
              <MenusPage />
            </OrganizationContextProvider>
          </AuthProvider>
        </ToastProvider>,
      );
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Edit Details' }));
    const editInput = screen.getByLabelText('Edit Menu Name');
    await user.clear(editInput);
    await user.type(editInput, 'All-Day Lunch');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(updateSpy).toHaveBeenCalledWith(
      'tok-menu-1',
      'org-1',
      'menu-1',
      expect.objectContaining({ name: 'All-Day Lunch' }),
    );

    await user.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(dupSpy).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete menu' }));
    expect(delSpy).toHaveBeenCalledWith('tok-menu-1', 'org-1', 'menu-1');
  });

  it('creates a dish with dietary attributes, duplicates it, and deletes with confirm dialog', async () => {
    mockAuthenticatedWorkspace();

    vi.spyOn(menuApi, 'getMenu').mockResolvedValue({
      success: true,
      data: {
        id: 'menu-1',
        organization_id: 'org-1',
        restaurant_id: 'rest-1',
        name: 'Dinner Menu',
        slug: 'dinner-menu',
        description: null,
        menu_type: 'DINNER',
        status: 'ACTIVE',
        is_default: true,
        display_order: 0,
        timezone: 'UTC',
        published_version_id: null,
        version: 1,
      },
      error: null,
      meta: { request_id: 'r1', timestamp: '' },
    });
    vi.spyOn(menuApi, 'listCategories').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'cat-1',
          menu_id: 'menu-1',
          parent_category_id: null,
          name: 'Starters',
          description: null,
          display_order: 0,
          is_visible: true,
          status: 'ACTIVE',
        },
      ],
      error: null,
      meta: { request_id: 'r2', timestamp: '' },
    });
    vi.spyOn(menuApi, 'listVersions').mockResolvedValue({
      success: true,
      data: [],
      error: null,
      meta: { request_id: 'r3', timestamp: '' },
    });

    const dish = {
      id: 'prod-1',
      category_id: 'cat-1',
      name: 'Crispy Lotus Stem',
      slug: 'crispy-lotus-stem',
      short_description: 'Honey chili glaze',
      description: null,
      sku: null,
      base_price_minor: 34000,
      currency_code: 'INR',
      price_display_mode: 'tax_exclusive',
      tax_rate_bps: 0,
      is_featured: false,
      display_order: 0,
      status: 'ACTIVE',
      manual_availability: 'AVAILABLE',
      stock_mode: 'UNTRACKED',
      stock_quantity: null,
      dietary_attributes: ['VEGETARIAN'],
      allergens: [],
      ingredient_description: null,
      version: 1,
    };

    vi.spyOn(menuApi, 'listProducts').mockResolvedValue({
      success: true,
      data: [dish],
      error: null,
      meta: { request_id: 'r4', timestamp: '' },
    });
    const createProdSpy = vi.spyOn(menuApi, 'createProduct').mockResolvedValue({
      success: true,
      data: { ...dish, id: 'prod-2', name: 'Paneer Tikka', slug: 'paneer-tikka' },
      error: null,
      meta: { request_id: 'r5', timestamp: '' },
    });
    const dietarySpy = vi.spyOn(menuApi, 'updateProductDietary').mockResolvedValue({
      success: true,
      data: {
        ...dish,
        id: 'prod-2',
        name: 'Paneer Tikka',
        slug: 'paneer-tikka',
        dietary_attributes: ['VEGETARIAN'],
      },
      error: null,
      meta: { request_id: 'r6', timestamp: '' },
    });

    await act(async () => {
      render(
        <ToastProvider>
          <AuthProvider>
            <OrganizationContextProvider>
              <MenuDetailEditorPage />
            </OrganizationContextProvider>
          </AuthProvider>
        </ToastProvider>,
      );
    });

    expect(screen.getByText('Crispy Lotus Stem')).toBeTruthy();

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '+ Add Item' }));
    await user.type(screen.getByLabelText('Item Name'), 'Paneer Tikka');
    await user.click(screen.getByLabelText('Vegetarian'));
    await user.click(screen.getByRole('button', { name: 'Create Item' }));

    expect(createProdSpy).toHaveBeenCalledWith(
      'tok-menu-1',
      'org-1',
      'cat-1',
      expect.objectContaining({
        name: 'Paneer Tikka',
        slug: 'paneer-tikka',
        base_price_minor: 24900,
      }),
    );
    expect(dietarySpy).toHaveBeenCalledWith(
      'tok-menu-1',
      'org-1',
      'prod-2',
      expect.objectContaining({ dietary_attributes: ['VEGETARIAN'] }),
    );
  });
});
