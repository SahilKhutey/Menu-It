import { apiRequest, apiTextRequest } from './api-client';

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

export interface ProductMediaDTO {
  id: string;
  media_asset_id: string;
  media_role: string;
  display_order: number;
  alt_text: string | null;
  image_url: string | null;
  thumbnail_url: string | null;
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
  ingredient_description: string | null;
  image_url?: string | null;
  thumbnail_url?: string | null;
  alt_text?: string | null;
  media?: ProductMediaDTO[];
  version: number;
}

export interface OptionItemDTO {
  id: string;
  name: string;
  price_adjustment_minor: number;
  explicit_price_minor?: number | null;
  is_available: boolean;
  display_order: number;
}

export interface OptionGroupDTO {
  id: string;
  product_id: string;
  name: string;
  selection_type: string;
  is_required: boolean;
  min_selections: number;
  max_selections: number;
  display_order: number;
  options: OptionItemDTO[];
}

export interface MenuVersionDTO {
  id: string;
  version_number: number;
  status: string;
  content_hash: string;
  published_at?: string | null;
  created_at?: string | null;
  snapshot_hash?: string;
  notes?: string | null;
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

  getMenu(token: string, organizationId: string, menuId: string) {
    return apiRequest<MenuDTO>(`/menus/${menuId}`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  createMenu(
    token: string,
    organizationId: string,
    restaurantId: string,
    payload: {
      name: string;
      slug: string;
      description?: string;
      menu_type?: string;
      is_default?: boolean;
    },
  ) {
    return apiRequest<MenuDTO>(`/restaurants/${restaurantId}/menus`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  updateMenu(
    token: string,
    organizationId: string,
    menuId: string,
    payload: {
      name?: string;
      slug?: string;
      description?: string | null;
      menu_type?: string;
      is_default?: boolean;
      display_order?: number;
    },
  ) {
    return apiRequest<MenuDTO>(`/menus/${menuId}`, {
      method: 'PATCH',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteMenu(token: string, organizationId: string, menuId: string) {
    return apiRequest<{ deleted_id: string }>(`/menus/${menuId}`, {
      method: 'DELETE',
      token,
      headers: orgHeader(organizationId),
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

  updateCategory(
    token: string,
    organizationId: string,
    categoryId: string,
    payload: {
      name?: string;
      description?: string | null;
      display_order?: number;
      is_visible?: boolean;
    },
  ) {
    return apiRequest<MenuCategoryDTO>(`/categories/${categoryId}`, {
      method: 'PATCH',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteCategory(token: string, organizationId: string, categoryId: string) {
    return apiRequest<{ deleted_id: string }>(`/categories/${categoryId}`, {
      method: 'DELETE',
      token,
      headers: orgHeader(organizationId),
    });
  },

  reorderCategories(
    token: string,
    organizationId: string,
    menuId: string,
    items: Array<{ id: string; display_order: number }>,
  ) {
    return apiRequest<MenuCategoryDTO[]>(`/menus/${menuId}/categories/reorder`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify({ items }),
    });
  },

  listProducts(token: string, organizationId: string, categoryId: string) {
    return apiRequest<MenuProductDTO[]>(`/categories/${categoryId}/products`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  getProduct(token: string, organizationId: string, productId: string) {
    return apiRequest<MenuProductDTO>(`/products/${productId}`, {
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
      short_description?: string;
      description?: string;
      base_price_minor: number;
      currency_code?: string;
      is_featured?: boolean;
      display_order?: number;
    },
  ) {
    return apiRequest<MenuProductDTO>(`/categories/${categoryId}/products`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  updateProduct(
    token: string,
    organizationId: string,
    productId: string,
    payload: {
      category_id?: string;
      name?: string;
      slug?: string;
      short_description?: string | null;
      description?: string | null;
      sku?: string | null;
      base_price_minor?: number;
      currency_code?: string;
      is_featured?: boolean;
      display_order?: number;
    },
  ) {
    return apiRequest<MenuProductDTO>(`/products/${productId}`, {
      method: 'PATCH',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteProduct(token: string, organizationId: string, productId: string) {
    return apiRequest<{ deleted_id: string }>(`/products/${productId}`, {
      method: 'DELETE',
      token,
      headers: orgHeader(organizationId),
    });
  },

  duplicateProduct(
    token: string,
    organizationId: string,
    productId: string,
    payload: { target_category_id?: string; name?: string; slug?: string } = {},
  ) {
    return apiRequest<MenuProductDTO>(`/products/${productId}/duplicate`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  reorderProducts(
    token: string,
    organizationId: string,
    categoryId: string,
    items: Array<{ id: string; display_order: number }>,
  ) {
    return apiRequest<MenuProductDTO[]>(`/categories/${categoryId}/products/reorder`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify({ items }),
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

  updateProductDietary(
    token: string,
    organizationId: string,
    productId: string,
    payload: {
      dietary_attributes: string[];
      allergens: Array<{ allergen_code: string; declaration: string }>;
      ingredient_description?: string | null;
    },
  ) {
    return apiRequest<MenuProductDTO>(`/products/${productId}/dietary`, {
      method: 'PUT',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  listVariantGroups(token: string, organizationId: string, productId: string) {
    return apiRequest<OptionGroupDTO[]>(`/products/${productId}/variant-groups`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  createVariantGroup(
    token: string,
    organizationId: string,
    productId: string,
    payload: {
      name: string;
      selection_type?: string;
      is_required?: boolean;
      min_selections?: number;
      max_selections?: number;
    },
  ) {
    return apiRequest<{ id: string; name: string; selection_type: string }>(
      `/products/${productId}/variant-groups`,
      {
        method: 'POST',
        token,
        headers: orgHeader(organizationId),
        body: JSON.stringify(payload),
      },
    );
  },

  createVariantOption(
    token: string,
    organizationId: string,
    groupId: string,
    payload: { name: string; price_adjustment_minor?: number; explicit_price_minor?: number },
  ) {
    return apiRequest<{ id: string; name: string }>(`/variant-groups/${groupId}/options`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteVariantGroup(token: string, organizationId: string, groupId: string) {
    return apiRequest<{ deleted_id: string }>(`/variant-groups/${groupId}`, {
      method: 'DELETE',
      token,
      headers: orgHeader(organizationId),
    });
  },

  listAddonGroups(token: string, organizationId: string, productId: string) {
    return apiRequest<OptionGroupDTO[]>(`/products/${productId}/addon-groups`, {
      token,
      headers: orgHeader(organizationId),
    });
  },

  createAddonGroup(
    token: string,
    organizationId: string,
    productId: string,
    payload: {
      name: string;
      selection_type?: string;
      is_required?: boolean;
      min_selections?: number;
      max_selections?: number;
    },
  ) {
    return apiRequest<{ id: string; name: string; selection_type: string }>(
      `/products/${productId}/addon-groups`,
      {
        method: 'POST',
        token,
        headers: orgHeader(organizationId),
        body: JSON.stringify(payload),
      },
    );
  },

  createAddonOption(
    token: string,
    organizationId: string,
    groupId: string,
    payload: { name: string; price_adjustment_minor?: number },
  ) {
    return apiRequest<{ id: string; name: string }>(`/addon-groups/${groupId}/options`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteAddonGroup(token: string, organizationId: string, groupId: string) {
    return apiRequest<{ deleted_id: string }>(`/addon-groups/${groupId}`, {
      method: 'DELETE',
      token,
      headers: orgHeader(organizationId),
    });
  },

  attachProductMedia(
    token: string,
    organizationId: string,
    productId: string,
    payload: {
      media_asset_id: string;
      media_role?: string;
      alt_text?: string | null;
      display_order?: number;
    },
  ) {
    return apiRequest<ProductMediaDTO>(`/products/${productId}/media`, {
      method: 'POST',
      token,
      headers: orgHeader(organizationId),
      body: JSON.stringify(payload),
    });
  },

  deleteProductMedia(token: string, organizationId: string, productId: string, mediaId: string) {
    return apiRequest<{ deleted_id: string }>(`/products/${productId}/media/${mediaId}`, {
      method: 'DELETE',
      token,
      headers: orgHeader(organizationId),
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
    return apiRequest<{ rolled_back_to: number }>(`/menus/${menuId}/rollback`, {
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

  exportCsv(token: string, organizationId: string, menuId: string) {
    return apiTextRequest(`/menus/${menuId}/exports`, {
      token,
      headers: orgHeader(organizationId),
    });
  },
};
