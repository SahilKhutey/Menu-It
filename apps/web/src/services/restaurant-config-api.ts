import type {
  OperationalSettingsDTO,
  RestaurantBrandingDTO,
  RestaurantProfileConfigDTO,
  RestaurantPublicationDTO,
  ServiceModeDTO,
  WeeklyHourRowDTO,
} from '@menu-it/shared-types';
import { apiRequest } from './api-client';

export interface MenuAppearanceDTO {
  layout: 'grid' | 'list' | 'editorial' | 'category_tabs' | 'compact' | 'featured';
  columns_mobile: number;
  columns_tablet: number;
  columns_desktop: number;
  show_item_images: boolean;
  show_item_descriptions: boolean;
  show_prices: boolean;
  show_dietary_labels: boolean;
  show_category_images: boolean;
  image_ratio: '1:1' | '4:3' | '16:9';
  card_style: 'flat' | 'rounded' | 'elevated';
  price_alignment: 'left' | 'right';
  category_navigation: 'sticky' | 'tabs' | 'none';
}

export interface LocalizationDTO {
  default_language: string;
  supported_languages: string[];
  locale: string;
  currency: string;
  timezone: string;
  direction: 'ltr' | 'rtl';
}

export interface DraftPreviewDTO {
  preview_id: string;
  restaurant_id: string;
  status: string;
  expires_at: string;
  draft: {
    profile: { public_name: string; description: string | null };
    branding: {
      primary_color: string;
      background_color: string;
      text_color: string;
      font_family: string;
    };
    menu_appearance: MenuAppearanceDTO;
    localization: LocalizationDTO;
  };
}

export const restaurantConfigApi = {
  getProfile: (restaurantId: string) =>
    apiRequest<RestaurantProfileConfigDTO>(`/api/v1/restaurants/${restaurantId}/profile`),

  updateProfile: (
    restaurantId: string,
    payload: Partial<
      Omit<RestaurantProfileConfigDTO, 'id' | 'organization_id' | 'restaurant_id' | 'version'>
    > & {
      expected_version?: number;
    },
  ) =>
    apiRequest<RestaurantProfileConfigDTO>(`/api/v1/restaurants/${restaurantId}/profile`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getBranding: (restaurantId: string) =>
    apiRequest<RestaurantBrandingDTO>(`/api/v1/restaurants/${restaurantId}/branding`),

  updateBranding: (
    restaurantId: string,
    payload: Partial<
      Omit<RestaurantBrandingDTO, 'id' | 'organization_id' | 'restaurant_id' | 'revision'>
    > & {
      expected_revision?: number;
    },
  ) =>
    apiRequest<RestaurantBrandingDTO>(`/api/v1/restaurants/${restaurantId}/branding`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getHours: (restaurantId: string) =>
    apiRequest<WeeklyHourRowDTO[]>(`/api/v1/restaurants/${restaurantId}/hours`),

  replaceHours: (
    restaurantId: string,
    days: Array<{
      day_of_week: number;
      is_closed: boolean;
      intervals: Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>;
    }>,
  ) =>
    apiRequest<WeeklyHourRowDTO[]>(`/api/v1/restaurants/${restaurantId}/hours`, {
      method: 'PUT',
      body: JSON.stringify({ days }),
    }),

  getServices: (restaurantId: string) =>
    apiRequest<ServiceModeDTO[]>(`/api/v1/restaurants/${restaurantId}/services`),

  updateServices: (
    restaurantId: string,
    modes: Array<{
      service_type: string;
      enabled: boolean;
      requires_customer_address?: boolean;
      accepts_scheduled_orders?: boolean;
      minimum_notice_minutes?: number;
    }>,
  ) =>
    apiRequest<ServiceModeDTO[]>(`/api/v1/restaurants/${restaurantId}/services`, {
      method: 'PUT',
      body: JSON.stringify({ modes }),
    }),

  getOperations: (restaurantId: string) =>
    apiRequest<OperationalSettingsDTO>(`/api/v1/restaurants/${restaurantId}/operations`),

  updateOperations: (
    restaurantId: string,
    payload: Omit<OperationalSettingsDTO, 'id' | 'revision'>,
  ) =>
    apiRequest<OperationalSettingsDTO>(`/api/v1/restaurants/${restaurantId}/operations`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  publishProfile: (
    restaurantId: string,
    payload: { public_slug?: string; change_summary?: string } = {},
  ) =>
    apiRequest<RestaurantPublicationDTO>(`/api/v1/restaurants/${restaurantId}/publish`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  unpublishProfile: (restaurantId: string) =>
    apiRequest<RestaurantPublicationDTO>(`/api/v1/restaurants/${restaurantId}/unpublish`, {
      method: 'POST',
    }),

  getMenuAppearance: (restaurantId: string) =>
    apiRequest<MenuAppearanceDTO>(`/api/v1/restaurants/${restaurantId}/menu-appearance`),

  updateMenuAppearance: (restaurantId: string, payload: MenuAppearanceDTO) =>
    apiRequest<MenuAppearanceDTO>(`/api/v1/restaurants/${restaurantId}/menu-appearance`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getLocalization: (restaurantId: string) =>
    apiRequest<LocalizationDTO>(`/api/v1/restaurants/${restaurantId}/localization`),

  updateLocalization: (restaurantId: string, payload: LocalizationDTO) =>
    apiRequest<LocalizationDTO>(`/api/v1/restaurants/${restaurantId}/localization`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  validateBranding: (restaurantId: string) =>
    apiRequest<{
      valid: boolean;
      contrast: { ratio: number; passes_aa_normal: boolean; passes_aa_large: boolean };
      font_supported: boolean;
    }>(`/api/v1/restaurants/${restaurantId}/branding/validate`, {
      method: 'POST',
    }),

  resetBranding: (restaurantId: string) =>
    apiRequest<{ reset: boolean; revision: number }>(
      `/api/v1/restaurants/${restaurantId}/branding/reset`,
      { method: 'POST' },
    ),

  createPreview: (restaurantId: string) =>
    apiRequest<DraftPreviewDTO>(`/api/v1/restaurants/${restaurantId}/preview`, {
      method: 'POST',
    }),

  getPublicProfile: (slug: string) =>
    apiRequest<Record<string, unknown>>(`/api/v1/public/restaurants/${slug}`),
};
