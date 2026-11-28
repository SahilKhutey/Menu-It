import { apiRequest } from '@/services/api-client';

export interface MenuDTO {
  id: string;
  organization_id: string;
  restaurant_id: string;
  name: string;
  slug: string;
  description: string | null;
  menu_type: string;
  status: string;
  is_default: boolean;
  display_order: number;
  timezone: string;
  published_version_id: string | null;
  version: number;
}

export interface MenuCategoryDTO {
  id: string;
  menu_id: string;
  parent_category_id: string | null;
  name: string;
  description: string | null;
  display_order: number;
  is_visible: boolean;
  status: string;
}

export interface MenuProductDTO {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  short_description: string | null;
  description: string | null;
  sku: string | null;
  base_price_minor: number;
  currency_code: string;
  price_display_mode: string;
  tax_rate_bps: number;
  is_featured: boolean;
  display_order: number;
  status: string;
  manual_availability: string;
  stock_mode: string;
  stock_quantity: number | null;
  dietary_attributes: string[];
  allergens: Array<{ allergen_code: string; declaration: string }>;
  version: number;
}

export interface MenuVersionDTO {
  id: string;
  version_number: number;
  status: string;
  content_hash: string;
  published_at: string | null;
}

function orgHeader(organizationId: string): Record<string, string> {
  return { 'X-Organization-ID': organizationId };
}

export const menuApi = {
  listMenus(token: string, organizationId: string, restaurantId: string) {
    return apiRequest<MenuDTO[]>(`/restaurants/${restaurantId}/menus`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  createMenu(
    token: string,
    organizationId: string,
    restaurantId: string,
    payload: { name: string; slug: string; menu_type?: string; description?: string },
  ) {
    return apiRequest<MenuDTO>(`/restaurants/${restaurantId}/menus`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  activateMenu(token: string, organizationId: string, menuId: string) {
    return apiRequest<MenuDTO>(`/menus/${menuId}/activate`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
    });
  },

  archiveMenu(token: string, organizationId: string, menuId: string) {
    return apiRequest<MenuDTO>(`/menus/${menuId}/archive`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
    });
  },

  duplicateMenu(
    token: string,
    organizationId: string,
    menuId: string,
    payload: { name: string; slug: string },
  ) {
    return apiRequest<MenuDTO>(`/menus/${menuId}/duplicate`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  listCategories(token: string, organizationId: string, menuId: string) {
    return apiRequest<MenuCategoryDTO[]>(`/menus/${menuId}/categories`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  createCategory(
    token: string,
    organizationId: string,
    menuId: string,
    payload: { name: string; description?: string; display_order?: number },
  ) {
    return apiRequest<MenuCategoryDTO>(`/menus/${menuId}/categories`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  listProducts(token: string, organizationId: string, categoryId: string) {
    return apiRequest<MenuProductDTO[]>(`/categories/${categoryId}/products`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  createProduct(
    token: string,
    organizationId: string,
    categoryId: string,
    payload: {
      name: string;
      slug: string;
      base_price_minor: number;
      currency_code?: string;
      short_description?: string;
    },
  ) {
    return apiRequest<MenuProductDTO>(`/categories/${categoryId}/products`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  updateProductAvailability(
    token: string,
    organizationId: string,
    productId: string,
    manualAvailability: string,
  ) {
    return apiRequest<MenuProductDTO>(`/products/${productId}/availability`, {
      method: 'PATCH',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify({ manual_availability: manualAvailability }),
    });
  },

  publishMenu(token: string, organizationId: string, menuId: string) {
    return apiRequest<{ version_id: string; version_number: number }>(`/menus/${menuId}/publish`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
    });
  },

  rollbackMenu(token: string, organizationId: string, menuId: string, versionId: string) {
    return apiRequest<{ version_id: string; version_number: number }>(`/menus/${menuId}/rollback`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify({ version_id: versionId }),
    });
  },

  listVersions(token: string, organizationId: string, menuId: string) {
    return apiRequest<MenuVersionDTO[]>(`/menus/${menuId}/versions`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  previewMenu(token: string, organizationId: string, menuId: string) {
    return apiRequest<Record<string, unknown>>(`/menus/${menuId}/preview`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
    });
  },

  importCsv(token: string, organizationId: string, menuId: string, csvText: string) {
    return apiRequest<{
      job_id: string;
      status: string;
      total_rows: number;
      valid_rows: number;
      invalid_rows: number;
      errors: Array<{ row: number; error: string }>;
    }>(`/menus/${menuId}/imports`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify({ csv_text: csvText }),
    });
  },
};
