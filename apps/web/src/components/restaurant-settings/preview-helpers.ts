import type { PreviewMenuCategory } from '@/components/restaurant-settings/LivePreviewPanel';
import { formatMinorPrice } from '@/lib/format';
import { menuApi } from '@/services/menu-api';
import { restaurantConfigApi, type MenuAppearanceDTO } from '@/services/restaurant-config-api';

export const DEFAULT_MENU_APPEARANCE: MenuAppearanceDTO = {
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

export async function loadRestaurantPreviewCategories(
  token: string,
  organizationId: string,
  restaurantId: string,
): Promise<PreviewMenuCategory[]> {
  try {
    const menusRes = await menuApi.listMenus(token, organizationId, restaurantId);
    const menus = menusRes.data ?? [];
    const primaryMenu = menus.find((m) => m.status === 'ACTIVE') ?? menus[0];
    if (!primaryMenu) return [];

    const catsRes = await menuApi.listCategories(token, organizationId, primaryMenu.id);
    const cats = (catsRes.data ?? []).filter((c) => c.is_visible).slice(0, 3);
    const loaded = await Promise.all(
      cats.map(async (cat) => {
        const prodRes = await menuApi.listProducts(token, organizationId, cat.id);
        const items = (prodRes.data ?? []).slice(0, 6).map((p) => ({
          id: p.id,
          name: p.name,
          price: formatMinorPrice(p.base_price_minor, p.currency_code),
          description: p.short_description ?? p.description,
          dietary: p.dietary_attributes,
          image_url: p.thumbnail_url ?? p.image_url ?? null,
        }));
        return { id: cat.id, name: cat.name, items };
      }),
    );
    return loaded.filter((c) => c.items.length > 0);
  } catch {
    return [];
  }
}

export async function loadStudioPreviewData(
  restaurantId: string,
  token?: string,
  organizationId?: string,
) {
  const ctx = { token, organizationId };
  const [profileRes, brandingRes, categories] = await Promise.all([
    restaurantConfigApi.getProfile(restaurantId, ctx).catch(() => null),
    restaurantConfigApi.getBranding(restaurantId, ctx).catch(() => null),
    token && organizationId
      ? loadRestaurantPreviewCategories(token, organizationId, restaurantId)
      : Promise.resolve([]),
  ]);
  return {
    restaurantName: profileRes?.data?.display_name || 'Restaurant Menu Preview',
    description: profileRes?.data?.short_description ?? null,
    branding: brandingRes?.data ?? null,
    categories,
  };
}
