import type {
  EffectiveConfigurationDTO,
  OperationalSettingsDTO,
  RestaurantBrandingDTO,
  RestaurantProfileConfigDTO,
  RestaurantPublicationDTO,
  ServiceModeDTO,
  ServiceType,
  WeeklyHourRowDTO,
} from '@menu-it/shared-types';
import { apiRequest, type APIRequestOptions } from './api-client';

export interface RestaurantConfigRequestContext {
  token?: string;
  organizationId?: string;
}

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

export interface ConfigurationRevisionDTO {
  id: string;
  revision_number: number;
  change_summary?: string | null;
  created_at: string;
}

function branchRequestOptions(ctx?: RestaurantConfigRequestContext): APIRequestOptions {
  return {
    token: ctx?.token,
    headers: ctx?.organizationId ? { 'X-Organization-ID': ctx.organizationId } : undefined,
  };
}

export const branchConfigApi = {
  getConfiguration(branchId: string, restaurantId: string, ctx?: RestaurantConfigRequestContext) {
    return apiRequest<EffectiveConfigurationDTO>(
      `/branches/${branchId}/configuration?restaurant_id=${encodeURIComponent(restaurantId)}`,
      branchRequestOptions(ctx),
    );
  },

  updateConfiguration(
    branchId: string,
    restaurantId: string,
    payload: {
      display_name_override?: string | null;
      public_phone_override?: string | null;
      schedule_override_enabled?: boolean | null;
      service_override_enabled?: boolean | null;
      settings?: Record<string, unknown> | null;
    },
    ctx?: RestaurantConfigRequestContext,
  ) {
    return apiRequest<{
      id: string;
      branch_id: string;
      display_name_override?: string | null;
      public_phone_override?: string | null;
      schedule_override_enabled: boolean;
      service_override_enabled: boolean;
      settings: Record<string, unknown>;
      revision: number;
    }>(`/branches/${branchId}/configuration?restaurant_id=${encodeURIComponent(restaurantId)}`, {
      ...branchRequestOptions(ctx),
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateServices(
    branchId: string,
    restaurantId: string,
    modes: Array<{
      service_type: ServiceType;
      enabled: boolean;
      requires_customer_address?: boolean;
      accepts_scheduled_orders?: boolean;
      minimum_notice_minutes?: number;
    }>,
    ctx?: RestaurantConfigRequestContext,
  ) {
    return apiRequest<ServiceModeDTO[]>(
      `/branches/${branchId}/services?restaurant_id=${encodeURIComponent(restaurantId)}`,
      {
        ...branchRequestOptions(ctx),
        method: 'PUT',
        body: JSON.stringify({ modes }),
      },
    );
  },

  replaceHours(
    branchId: string,
    restaurantId: string,
    days: Array<{
      day_of_week: number;
      is_closed: boolean;
      intervals: Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>;
    }>,
    ctx?: RestaurantConfigRequestContext,
  ) {
    return apiRequest<WeeklyHourRowDTO[]>(
      `/branches/${branchId}/hours?restaurant_id=${encodeURIComponent(restaurantId)}`,
      {
        ...branchRequestOptions(ctx),
        method: 'PUT',
        body: JSON.stringify({ days }),
      },
    );
  },

  resetConfiguration(
    branchId: string,
    restaurantId: string,
    payload: {
      reset_schedule?: boolean;
      reset_services?: boolean;
      reset_menus?: boolean;
    } = {},
    ctx?: RestaurantConfigRequestContext,
  ) {
    return apiRequest<{ branch_id: string; revision: number; reset: boolean }>(
      `/branches/${branchId}/configuration/reset?restaurant_id=${encodeURIComponent(restaurantId)}`,
      {
        ...branchRequestOptions(ctx),
        method: 'POST',
        body: JSON.stringify({
          reset_schedule: payload.reset_schedule ?? true,
          reset_services: payload.reset_services ?? true,
          reset_menus: payload.reset_menus ?? true,
        }),
      },
    );
  },
};

export interface DraftPreviewDTO {
  preview_id: string;
  restaurant_id: string;
  status: string;
  expires_at: string;
  draft: {
    profile: { public_name: string; description: string | null };
    branding: {
      primary_color: string;
      secondary_color?: string;
      accent_color?: string;
      background_color: string;
      text_color: string;
      font_family: string;
      border_radius?: string;
      theme_preset?: string | null;
      logo_url?: string | null;
      cover_image_url?: string | null;
    };
    menu_appearance: MenuAppearanceDTO;
    localization: LocalizationDTO;
  };
}

function buildOptions(
  ctx?: RestaurantConfigRequestContext,
  init: APIRequestOptions = {},
): APIRequestOptions {
  const headers: Record<string, string> = {
    ...(init.headers as Record<string, string> | undefined),
  };
  if (ctx?.organizationId) {
    headers['X-Organization-ID'] = ctx.organizationId;
  }
  return {
    ...init,
    token: ctx?.token ?? init.token,
    headers,
  };
}

export const restaurantConfigApi = {
  getProfile: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<RestaurantProfileConfigDTO>(
      `/restaurants/${restaurantId}/profile`,
      buildOptions(ctx),
    ),

  updateProfile: (
    restaurantId: string,
    payload: Partial<
      Omit<RestaurantProfileConfigDTO, 'id' | 'organization_id' | 'restaurant_id' | 'version'>
    > & {
      expected_version?: number;
    },
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<RestaurantProfileConfigDTO>(
      `/restaurants/${restaurantId}/profile`,
      buildOptions(ctx, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    ),

  getBranding: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<RestaurantBrandingDTO>(`/restaurants/${restaurantId}/branding`, buildOptions(ctx)),

  updateBranding: (
    restaurantId: string,
    payload: Partial<
      Omit<RestaurantBrandingDTO, 'id' | 'organization_id' | 'restaurant_id' | 'revision'>
    > & {
      expected_revision?: number;
    },
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<RestaurantBrandingDTO>(
      `/restaurants/${restaurantId}/branding`,
      buildOptions(ctx, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    ),

  getHours: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<WeeklyHourRowDTO[]>(`/restaurants/${restaurantId}/hours`, buildOptions(ctx)),

  replaceHours: (
    restaurantId: string,
    days: Array<{
      day_of_week: number;
      is_closed: boolean;
      intervals: Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>;
    }>,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<WeeklyHourRowDTO[]>(
      `/restaurants/${restaurantId}/hours`,
      buildOptions(ctx, {
        method: 'PUT',
        body: JSON.stringify({ days }),
      }),
    ),

  getServices: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<ServiceModeDTO[]>(`/restaurants/${restaurantId}/services`, buildOptions(ctx)),

  updateServices: (
    restaurantId: string,
    modes: Array<{
      service_type: string;
      enabled: boolean;
      requires_customer_address?: boolean;
      accepts_scheduled_orders?: boolean;
      minimum_notice_minutes?: number;
    }>,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<ServiceModeDTO[]>(
      `/restaurants/${restaurantId}/services`,
      buildOptions(ctx, {
        method: 'PUT',
        body: JSON.stringify({ modes }),
      }),
    ),

  getOperations: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<OperationalSettingsDTO>(
      `/restaurants/${restaurantId}/operations`,
      buildOptions(ctx),
    ),

  listScheduleExceptions: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<
      Array<{
        id: string;
        exception_date: string;
        exception_type: string;
        reason?: string | null;
        intervals?: Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>;
      }>
    >(`/restaurants/${restaurantId}/schedule-exceptions`, buildOptions(ctx)),

  upsertScheduleException: (
    restaurantId: string,
    payload: {
      exception_date: string;
      exception_type: 'closed' | 'special_hours';
      reason?: string | null;
      intervals?: Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>;
    },
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<{
      id: string;
      exception_date: string;
      exception_type: string;
      reason?: string | null;
    }>(
      `/restaurants/${restaurantId}/schedule-exceptions`,
      buildOptions(ctx, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),

  deleteScheduleException: (
    restaurantId: string,
    exceptionId: string,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<void>(
      `/restaurants/${restaurantId}/schedule-exceptions/${exceptionId}`,
      buildOptions(ctx, { method: 'DELETE' }),
    ),

  updateOperations: (
    restaurantId: string,
    payload: Omit<OperationalSettingsDTO, 'id' | 'revision'>,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<OperationalSettingsDTO>(
      `/restaurants/${restaurantId}/operations`,
      buildOptions(ctx, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    ),

  publishProfile: (
    restaurantId: string,
    payload: { public_slug?: string; change_summary?: string } = {},
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<RestaurantPublicationDTO>(
      `/restaurants/${restaurantId}/publish`,
      buildOptions(ctx, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    ),

  unpublishProfile: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<RestaurantPublicationDTO>(
      `/restaurants/${restaurantId}/unpublish`,
      buildOptions(ctx, {
        method: 'POST',
      }),
    ),

  listPublications: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<ConfigurationRevisionDTO[]>(
      `/restaurants/${restaurantId}/publications`,
      buildOptions(ctx),
    ),

  restorePublication: (
    restaurantId: string,
    revisionNumber: number,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<RestaurantPublicationDTO>(
      `/restaurants/${restaurantId}/publications/${revisionNumber}/restore`,
      buildOptions(ctx, { method: 'POST' }),
    ),

  getMenuAppearance: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<MenuAppearanceDTO>(
      `/restaurants/${restaurantId}/menu-appearance`,
      buildOptions(ctx),
    ),

  updateMenuAppearance: (
    restaurantId: string,
    payload: MenuAppearanceDTO,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<MenuAppearanceDTO>(
      `/restaurants/${restaurantId}/menu-appearance`,
      buildOptions(ctx, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    ),

  getLocalization: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<LocalizationDTO>(`/restaurants/${restaurantId}/localization`, buildOptions(ctx)),

  updateLocalization: (
    restaurantId: string,
    payload: LocalizationDTO,
    ctx?: RestaurantConfigRequestContext,
  ) =>
    apiRequest<LocalizationDTO>(
      `/restaurants/${restaurantId}/localization`,
      buildOptions(ctx, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    ),

  validateBranding: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<{
      valid: boolean;
      contrast: { ratio: number; passes_aa_normal: boolean; passes_aa_large: boolean };
      font_supported: boolean;
    }>(
      `/restaurants/${restaurantId}/branding/validate`,
      buildOptions(ctx, {
        method: 'POST',
      }),
    ),

  resetBranding: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<{ reset: boolean; revision: number }>(
      `/restaurants/${restaurantId}/branding/reset`,
      buildOptions(ctx, { method: 'POST' }),
    ),

  createPreview: (restaurantId: string, ctx?: RestaurantConfigRequestContext) =>
    apiRequest<DraftPreviewDTO>(
      `/restaurants/${restaurantId}/preview`,
      buildOptions(ctx, {
        method: 'POST',
      }),
    ),

  getPublicProfile: (slug: string) =>
    apiRequest<Record<string, unknown>>(`/public/restaurants/${slug}`, { skipAuth: true }),
};
