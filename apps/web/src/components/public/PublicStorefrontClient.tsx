'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { resolveBorderRadiusCss } from '@menu-it/theme-engine';
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  LiveRegion,
  formatCartAnnouncement,
} from '@menu-it/ui';
import { apiConfig } from '@/config/api.config';
import { resolveMediaUrl } from '@/lib/format';
import { orderingApi, type CartSummaryDTO } from '@/services/ordering-api';

export interface PublicProductVariantOption {
  id: string;
  name: string;
  price_adjustment_minor: number;
  explicit_price_minor?: number | null;
}

export interface PublicProductVariantGroup {
  id: string;
  name: string;
  selection_type?: string;
  is_required?: boolean;
  min_selections?: number;
  max_selections?: number;
  options?: PublicProductVariantOption[];
}

export interface PublicProductAddonOption {
  id: string;
  name: string;
  price_minor: number;
}

export interface PublicProductAddonGroup {
  id: string;
  name: string;
  selection_type?: string;
  is_required?: boolean;
  min_select?: number;
  max_select?: number;
  min_selections?: number;
  max_selections?: number;
  options?: PublicProductAddonOption[];
}

export type AllergenEntry =
  | string
  | { name?: string; label?: string; code?: string; allergen_code?: string; declaration?: string };

export interface PublicProduct {
  id: string;
  name: string;
  short_description?: string | null;
  description?: string | null;
  base_price_minor: number;
  currency_code: string;
  available: boolean;
  dietary_tags?: string[];
  dietary_attributes?: string[];
  allergens?: AllergenEntry[];
  image_url?: string | null;
  thumbnail_url?: string | null;
  alt_text?: string | null;
  variant_groups?: PublicProductVariantGroup[];
  addon_groups?: PublicProductAddonGroup[];
}

export interface PublicCategory {
  id: string;
  name: string;
  description?: string | null;
  products?: PublicProduct[];
}

export interface PublicMenuSnapshot {
  version_id: string;
  version_number: number;
  menu_id?: string;
  snapshot: {
    id?: string;
    name: string;
    description?: string | null;
    menu_type?: string;
    categories?: PublicCategory[];
  };
}

export interface PublicStorefrontData {
  public_slug: string;
  display_name?: string;
  public_name?: string;
  short_description?: string | null;
  description?: string | null;
  cuisine_type?: string | null;
  price_range?: string | null;
  timezone?: string;
  currency_code?: string;
  enabled_services?: string[];
  branding?: {
    primary_color?: string;
    secondary_color?: string;
    accent_color?: string;
    background_color?: string;
    text_color?: string;
    font_family?: string;
    border_radius?: string | null;
    logo_url?: string | null;
    cover_image_url?: string | null;
  };
  appearance?: {
    layout?: string;
    template_id?: string;
    layout_mode?: string;
    show_prices?: boolean;
    show_descriptions?: boolean;
    show_item_descriptions?: boolean;
    show_item_images?: boolean;
    show_dietary_labels?: boolean;
    card_style?: string;
    price_alignment?: 'left' | 'right' | string;
    category_navigation?: 'sticky' | 'tabs' | 'none' | string;
    image_ratio?: '1:1' | '4:3' | '16:9' | string;
    columns_mobile?: number;
    columns_tablet?: number;
    columns_desktop?: number;
  };
  localization?: {
    default_language?: string;
    locale?: string;
    currency?: string;
    currency_code?: string;
    direction?: 'ltr' | 'rtl' | string;
  };
  branches?: Array<{
    id: string;
    name: string;
    slug: string;
    city?: string | null;
  }>;
  active_branch?: {
    id: string;
    name: string;
    slug: string;
    display_name_override?: string | null;
    public_phone_override?: string | null;
    address_line_1?: string | null;
    city?: string | null;
    service_override_enabled?: boolean;
    schedule_override_enabled?: boolean;
    enabled_services?: string[];
    weekly_hours?: Record<
      string,
      Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>
    > | null;
  } | null;
  weekly_hours?: Record<
    string,
    Array<{ opens_at: string; closes_at: string; closes_next_day?: boolean }>
  >;
  payment_options?: {
    cash_enabled?: boolean;
    online_payments_enabled?: boolean;
    payment_gateway_mode?: 'disabled' | 'sandbox' | 'live' | string;
    online_provider?: string | null;
  };
  menus?: PublicMenuSnapshot[];
}

function getDietaryTags(product: PublicProduct): string[] {
  return product.dietary_attributes ?? product.dietary_tags ?? [];
}

function formatAllergens(allergens?: AllergenEntry[]): string {
  if (!allergens || allergens.length === 0) return '';
  return allergens
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      const codeOrLabel = entry.label || entry.name || entry.allergen_code || entry.code || '';
      if (!codeOrLabel) return '';
      return entry.declaration ? `${codeOrLabel} (${entry.declaration})` : codeOrLabel;
    })
    .filter(Boolean)
    .join(', ');
}

function formatMoney(minor: number, currency: string, locale = 'en-US'): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency || 'INR',
      minimumFractionDigits: 2,
    }).format((minor || 0) / 100);
  } catch {
    return `${currency || 'INR'} ${((minor || 0) / 100).toFixed(2)}`;
  }
}

function sendAnalyticsEvent(
  slug: string,
  eventType: 'menu_view' | 'item_view' | 'search_query',
  extra?: { menu_id?: string; branch_id?: string; label_key?: string },
) {
  try {
    void fetch(`${apiConfig.baseUrl}/public/restaurants/${encodeURIComponent(slug)}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: eventType,
        menu_id: extra?.menu_id ?? null,
        branch_id: extra?.branch_id ?? null,
        label_key: extra?.label_key ?? null,
      }),
      keepalive: true,
    }).catch(() => {
      // Non-blocking analytics
    });
  } catch {
    // Non-blocking analytics
  }
}

export function PublicStorefrontClient({
  storefront,
  tableNumber,
  tableId,
  diningSessionId,
  initialBranchSlug,
}: {
  storefront: PublicStorefrontData;
  tableNumber?: string;
  tableId?: string;
  diningSessionId?: string;
  initialBranchSlug?: string;
}) {
  const menus = useMemo(() => storefront.menus ?? [], [storefront.menus]);
  const [selectedMenuIdx, setSelectedMenuIdx] = useState(0);
  const [selectedCategoryTabId, setSelectedCategoryTabId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [dietaryFilter, setDietaryFilter] = useState<string>('ALL');
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string[]>>({});
  const [selectedAddons, setSelectedAddons] = useState<Record<string, string[]>>({});
  const [itemQuantity, setItemQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState('');
  const [cart, setCart] = useState<CartSummaryDTO | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const onlinePaymentsEnabled = Boolean(storefront.payment_options?.online_payments_enabled);
  const paymentGatewayMode = storefront.payment_options?.payment_gateway_mode ?? 'disabled';
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'razorpay'>('cash');
  useEffect(() => {
    if (!onlinePaymentsEnabled && paymentMethod !== 'cash') {
      setPaymentMethod('cash');
    }
  }, [onlinePaymentsEnabled, paymentMethod]);
  const [cartOpen, setCartOpen] = useState(false);
  const [publicReviews, setPublicReviews] = useState<{
    review_count: number;
    average_rating: string;
    reviews: Array<{
      id: string;
      rating: number;
      title?: string | null;
      comment?: string | null;
      is_verified_purchase?: boolean;
      staff_reply?: string | null;
      created_at: string;
    }>;
  } | null>(null);
  const [publicPromos, setPublicPromos] = useState<
    Array<{
      id: string;
      code: string;
      title: string;
      discount_type: string;
      discount_value: number;
    }>
  >([]);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    title: string;
    discount_minor: number;
  } | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoBusy, setPromoBusy] = useState(false);

  const cartStorageKey = `menu-it:cart:${storefront.public_slug}:${storefront.active_branch?.id || storefront.branches?.[0]?.id || 'default'}`;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.sessionStorage.getItem(cartStorageKey);
      if (!saved) return;
      const parsed = JSON.parse(saved) as { cart?: CartSummaryDTO; guestToken?: string | null };
      if (parsed.cart?.id && Array.isArray(parsed.cart.items) && parsed.cart.items.length > 0) {
        setCart(parsed.cart);
        if (parsed.guestToken) setGuestToken(parsed.guestToken);
      }
    } catch {
      // Ignore corrupt session storage
    }
  }, [cartStorageKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (cart && cart.items.length > 0) {
        window.sessionStorage.setItem(cartStorageKey, JSON.stringify({ cart, guestToken }));
      } else {
        window.sessionStorage.removeItem(cartStorageKey);
      }
    } catch {
      // Ignore quota errors
    }
  }, [cart, guestToken, cartStorageKey]);
  const effectiveServices = useMemo(
    () =>
      storefront.active_branch?.service_override_enabled &&
      storefront.active_branch.enabled_services
        ? storefront.active_branch.enabled_services
        : (storefront.enabled_services ?? []),
    [storefront.active_branch, storefront.enabled_services],
  );
  const availableOrderTypes = useMemo(() => {
    const enabled = new Set(effectiveServices.map((s) => s.toUpperCase()));
    const modes: Array<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'> = [];
    const canDineIn = Boolean(tableId && diningSessionId);
    if (canDineIn && (enabled.size === 0 || enabled.has('DINE_IN'))) {
      modes.push('DINE_IN');
    }
    if (enabled.size === 0 || enabled.has('TAKEAWAY')) {
      modes.push('TAKEAWAY');
    }
    if (enabled.has('DELIVERY')) {
      modes.push('DELIVERY');
    }
    if (modes.length === 0 && enabled.size > 0 && enabled.has('DINE_IN') && !canDineIn) {
      return [];
    }
    return modes;
  }, [effectiveServices, tableId, diningSessionId]);
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY' | 'DELIVERY'>(() =>
    tableId && diningSessionId ? 'DINE_IN' : (availableOrderTypes[0] ?? 'TAKEAWAY'),
  );
  useEffect(() => {
    if (availableOrderTypes.length > 0 && !availableOrderTypes.includes(orderType)) {
      setOrderType(availableOrderTypes[0]);
    }
  }, [availableOrderTypes, orderType]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState(() =>
    tableNumber && !diningSessionId ? `Table ${tableNumber}` : '',
  );
  const [deliveryAddress1, setDeliveryAddress1] = useState('');
  const [deliveryCity, setDeliveryCity] = useState('');
  const [deliveryPostalCode, setDeliveryPostalCode] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const [busyCartItemIds, setBusyCartItemIds] = useState<Record<string, boolean>>({});
  const [cartAnnouncement, setCartAnnouncement] = useState('');
  const [qrErrorBanner, setQrErrorBanner] = useState<string | null>(null);
  const checkoutIdemKeyRef = useRef<{ cartKey: string; key: string } | null>(null);
  const searchAnalyticsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPromoSubtotalRef = useRef<number | null>(null);
  const lastPromoOrderTypeRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const code = new URLSearchParams(window.location.search).get('qrError');
    if (code === 'invalid_table') {
      setQrErrorBanner(
        'This table QR code is invalid or expired. You can still browse the menu below.',
      );
    } else if (code === 'invalid') {
      setQrErrorBanner('This QR code is inactive or invalid. Showing the restaurant menu instead.');
    } else if (code === 'unavailable') {
      setQrErrorBanner(
        'We could not verify the QR code right now. Please check with staff before placing a dine-in order.',
      );
    }
  }, []);

  useEffect(() => {
    return () => {
      if (searchAnalyticsTimerRef.current) clearTimeout(searchAnalyticsTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!appliedPromo) {
      lastPromoSubtotalRef.current = cart?.totals.subtotal_minor ?? null;
      lastPromoOrderTypeRef.current = orderType;
      return;
    }
    const curSubtotal = cart?.totals.subtotal_minor ?? null;
    if (
      (lastPromoSubtotalRef.current !== null && lastPromoSubtotalRef.current !== curSubtotal) ||
      (lastPromoOrderTypeRef.current !== null && lastPromoOrderTypeRef.current !== orderType)
    ) {
      setAppliedPromo(null);
      setPromoError('Cart or order type changed. Please re-apply your promo code.');
    }
    lastPromoSubtotalRef.current = curSubtotal;
    lastPromoOrderTypeRef.current = orderType;
  }, [appliedPromo, cart?.totals.subtotal_minor, orderType]);

  const modalPricing = useMemo(() => {
    if (!selectedProduct) return { unitMinor: 0, totalMinor: 0 };
    let explicitMinor: number | null = null;
    let variantAdj = 0;
    for (const vg of selectedProduct.variant_groups ?? []) {
      const chosenIds = new Set(selectedVariants[vg.id] ?? []);
      for (const opt of vg.options ?? []) {
        if (!chosenIds.has(opt.id)) continue;
        if (opt.explicit_price_minor != null) {
          explicitMinor = opt.explicit_price_minor;
        } else {
          variantAdj += opt.price_adjustment_minor;
        }
      }
    }
    let addonSum = 0;
    for (const ag of selectedProduct.addon_groups ?? []) {
      const chosenIds = new Set(selectedAddons[ag.id] ?? []);
      for (const opt of ag.options ?? []) {
        if (chosenIds.has(opt.id)) {
          addonSum += opt.price_minor;
        }
      }
    }
    const baseOrExplicit = explicitMinor ?? selectedProduct.base_price_minor;
    const unitMinor = Math.max(
      0,
      baseOrExplicit + (explicitMinor == null ? variantAdj : 0) + addonSum,
    );
    return { unitMinor, totalMinor: unitMinor * itemQuantity };
  }, [selectedProduct, selectedVariants, selectedAddons, itemQuantity]);

  const openProduct = (product: PublicProduct) => {
    setCartMessage(null);
    const initVariants: Record<string, string[]> = {};
    for (const vg of product.variant_groups ?? []) {
      const isSingle = vg.selection_type !== 'multiple';
      if (vg.is_required && isSingle && (vg.options?.length ?? 0) > 0) {
        initVariants[vg.id] = [vg.options![0].id];
      } else {
        initVariants[vg.id] = [];
      }
    }
    setSelectedVariants(initVariants);
    setSelectedAddons({});
    setItemQuantity(1);
    setItemNotes('');
    setModalError(null);
    setSelectedProduct(product);
    sendAnalyticsEvent(storefront.public_slug, 'item_view', {
      label_key: product.name,
    });
  };

  useEffect(() => {
    if (!selectedProduct && !cartOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (cartOpen) setCartOpen(false);
        if (selectedProduct) setSelectedProduct(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedProduct, cartOpen]);

  const activeBranchId = storefront.active_branch?.id || storefront.branches?.[0]?.id || null;

  const activeMenu = menus[selectedMenuIdx] ?? menus[0] ?? null;
  const templateId = storefront.appearance?.layout || storefront.appearance?.template_id || 'grid';
  const showPrices = storefront.appearance?.show_prices !== false;
  const showDescriptions =
    (storefront.appearance?.show_item_descriptions ?? storefront.appearance?.show_descriptions) !==
    false;
  const showDietaryLabels = storefront.appearance?.show_dietary_labels !== false;
  const showItemImages = storefront.appearance?.show_item_images !== false;
  const cardStyle = storefront.appearance?.card_style ?? 'rounded';
  const priceAlignment = storefront.appearance?.price_alignment === 'left' ? 'left' : 'right';
  const categoryNavigation =
    storefront.appearance?.category_navigation ??
    (templateId === 'category_tabs' ? 'tabs' : 'sticky');
  const imageAspectRatio =
    storefront.appearance?.image_ratio === '1:1'
      ? '1 / 1'
      : storefront.appearance?.image_ratio === '16:9'
        ? '16 / 9'
        : '4 / 3';
  const brandBorderRadius =
    cardStyle === 'flat' ? '0px' : resolveBorderRadiusCss(storefront.branding?.border_radius);
  const desktopCols = storefront.appearance?.columns_desktop ?? 3;
  const coverImageUrl = resolveMediaUrl(storefront.branding?.cover_image_url);
  const logoUrl = resolveMediaUrl(storefront.branding?.logo_url);
  const currencyFallback =
    storefront.localization?.currency ||
    storefront.localization?.currency_code ||
    storefront.currency_code ||
    'INR';
  const locale =
    storefront.localization?.locale || storefront.localization?.default_language || 'en-US';
  const direction = storefront.localization?.direction === 'rtl' ? 'rtl' : 'ltr';
  const restaurantTitle =
    storefront.active_branch?.display_name_override ||
    storefront.display_name ||
    storefront.public_name ||
    storefront.public_slug;
  const effectiveWeeklyHours =
    storefront.active_branch?.schedule_override_enabled && storefront.active_branch.weekly_hours
      ? storefront.active_branch.weekly_hours
      : storefront.weekly_hours;
  const hasWeeklyHours = Boolean(
    effectiveWeeklyHours && Object.keys(effectiveWeeklyHours).length > 0,
  );
  const [showWeeklyHours, setShowWeeklyHours] = useState(false);
  const weekdayNames = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];
  const [storefrontNow, setStorefrontNow] = useState<{ dow: number; minutes: number } | null>(null);
  useEffect(() => {
    const tz = storefront.timezone || 'UTC';
    const compute = () => {
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          weekday: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(new Date());
        const wk = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
        const wkMap: Record<string, number> = {
          Mon: 0,
          Tue: 1,
          Wed: 2,
          Thu: 3,
          Fri: 4,
          Sat: 5,
          Sun: 6,
        };
        const hr = Number(parts.find((p) => p.type === 'hour')?.value || '0') % 24;
        const mn = Number(parts.find((p) => p.type === 'minute')?.value || '0');
        setStorefrontNow({ dow: wkMap[wk] ?? 0, minutes: hr * 60 + mn });
      } catch {
        const d = new Date();
        setStorefrontNow({
          dow: (d.getDay() + 6) % 7,
          minutes: d.getHours() * 60 + d.getMinutes(),
        });
      }
    };
    compute();
  }, [storefront.timezone]);
  const todayPythonDow = storefrontNow ? String(storefrontNow.dow) : '';
  const todayIntervals = todayPythonDow ? (effectiveWeeklyHours?.[todayPythonDow] ?? []) : [];
  const isOpenNow = useMemo(() => {
    if (!storefrontNow || !effectiveWeeklyHours || Object.keys(effectiveWeeklyHours).length === 0)
      return null;
    const toMinutes = (hhmm: string): number | null => {
      const m = /^(\d{1,2}):(\d{2})/.exec(hhmm.trim());
      if (!m) return null;
      return Number(m[1]) * 60 + Number(m[2]);
    };
    const currentDow = storefrontNow.dow;
    const prevDow = (currentDow + 6) % 7;
    const currentMinutes = storefrontNow.minutes;

    for (const iv of effectiveWeeklyHours[String(currentDow)] ?? []) {
      const start = toMinutes(iv.opens_at);
      const end = toMinutes(iv.closes_at);
      if (start === null || end === null) continue;
      if (iv.closes_next_day || end <= start) {
        if (currentMinutes >= start) return true;
      } else if (currentMinutes >= start && currentMinutes < end) {
        return true;
      }
    }
    for (const iv of effectiveWeeklyHours[String(prevDow)] ?? []) {
      const start = toMinutes(iv.opens_at);
      const end = toMinutes(iv.closes_at);
      if (start === null || end === null) continue;
      if ((iv.closes_next_day || end <= start) && currentMinutes < end) {
        return true;
      }
    }
    return false;
  }, [effectiveWeeklyHours, storefrontNow]);

  useEffect(() => {
    sendAnalyticsEvent(storefront.public_slug, 'menu_view', {
      branch_id: storefront.active_branch?.id,
    });
  }, [storefront.public_slug, storefront.active_branch?.id]);

  useEffect(() => {
    let active = true;
    const slug = encodeURIComponent(storefront.public_slug);
    Promise.all([
      fetch(`${apiConfig.baseUrl}/public/restaurants/${slug}/reviews`)
        .then(async (r) =>
          r && r.ok && r.status !== 204
            ? ((await r.json()) as {
                data?: {
                  summary?: { review_count: number; average_rating: string };
                  reviews?: Array<{
                    id: string;
                    rating: number;
                    title?: string | null;
                    comment?: string | null;
                    is_verified_purchase?: boolean;
                    staff_reply?: string | null;
                    created_at: string;
                  }>;
                };
              })
            : null,
        )
        .catch(() => null),
      fetch(`${apiConfig.baseUrl}/public/restaurants/${slug}/promotions`)
        .then(async (r) =>
          r && r.ok && r.status !== 204
            ? ((await r.json()) as {
                data?: Array<{
                  id: string;
                  code: string;
                  title: string;
                  discount_type: string;
                  discount_value: number;
                }>;
              })
            : null,
        )
        .catch(() => null),
    ]).then(([revJson, promoJson]) => {
      if (!active) return;
      if (revJson?.data?.summary) {
        setPublicReviews({
          review_count: revJson.data.summary.review_count ?? 0,
          average_rating: revJson.data.summary.average_rating ?? '0.00',
          reviews: Array.isArray(revJson.data.reviews) ? revJson.data.reviews : [],
        });
      }
      if (Array.isArray(promoJson?.data)) {
        setPublicPromos(promoJson.data);
      }
    });
    return () => {
      active = false;
    };
  }, [storefront.public_slug]);

  const allDietaryTags = useMemo(() => {
    const tags = new Set<string>();
    for (const menu of menus) {
      for (const cat of menu.snapshot.categories ?? []) {
        for (const prod of cat.products ?? []) {
          for (const tag of getDietaryTags(prod)) {
            tags.add(tag);
          }
        }
      }
    }
    return Array.from(tags).sort();
  }, [menus]);

  const filteredCategories = useMemo(() => {
    if (!activeMenu) return [];
    const q = searchQuery.trim().toLowerCase();
    return (activeMenu.snapshot.categories ?? [])
      .map((cat) => {
        const products = (cat.products ?? []).filter((prod) => {
          if (availableOnly && !prod.available) return false;
          const productTags = getDietaryTags(prod);
          if (dietaryFilter !== 'ALL') {
            const tags = productTags.map((t) => t.toLowerCase());
            if (!tags.includes(dietaryFilter.toLowerCase())) return false;
          }
          if (!q) return true;
          const haystack = [
            prod.name,
            prod.short_description ?? '',
            prod.description ?? '',
            ...productTags,
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...cat, products };
      })
      .filter((cat) => cat.products.length > 0);
  }, [activeMenu, searchQuery, availableOnly, dietaryFilter]);

  const isGridTemplate =
    templateId === 'grid' ||
    templateId === 'modern' ||
    templateId === 'editorial' ||
    templateId === 'featured' ||
    templateId === 'category_tabs';

  const activeTabId =
    selectedCategoryTabId && filteredCategories.some((c) => c.id === selectedCategoryTabId)
      ? selectedCategoryTabId
      : (filteredCategories[0]?.id ?? null);
  const displayedCategories =
    categoryNavigation === 'tabs' && filteredCategories.length > 0 && activeTabId
      ? filteredCategories.filter((cat) => cat.id === activeTabId)
      : filteredCategories;

  return (
    <div
      className="restaurant-theme"
      dir={direction}
      style={
        {
          '--brand-primary': storefront.branding?.primary_color || '#f97316',
          '--brand-secondary': storefront.branding?.secondary_color || '#ea580c',
          '--brand-accent': storefront.branding?.accent_color || '#fff7ed',
          '--background': storefront.branding?.background_color || '#ffffff',
          '--foreground': storefront.branding?.text_color || '#111827',
          fontFamily: storefront.branding?.font_family || 'inherit',
          minHeight: '100vh',
          background: 'var(--background)',
          color: 'var(--foreground)',
        } as React.CSSProperties
      }
    >
      <Container size="lg" style={{ padding: '28px 20px 64px' }}>
        {qrErrorBanner && (
          <div style={{ marginBottom: 16 }}>
            <Alert variant="destructive">{qrErrorBanner}</Alert>
          </div>
        )}
        {/* Hero / Header */}
        <header
          style={{
            marginBottom: 24,
            padding: 24,
            borderRadius: 16,
            border: '1px solid var(--border)',
            background:
              templateId === 'bistro'
                ? 'linear-gradient(135deg, rgba(249,115,22,0.08), rgba(15,23,42,0.04))'
                : 'var(--card)',
          }}
        >
          {coverImageUrl && (
            <div style={{ marginBottom: 16, overflow: 'hidden', borderRadius: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverImageUrl}
                alt={`${restaurantTitle} cover`}
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block' }}
              />
            </div>
          )}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                {logoUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={logoUrl}
                    alt={`${restaurantTitle} logo`}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    style={{
                      width: 56,
                      height: 56,
                      objectFit: 'cover',
                      borderRadius: 12,
                      border: '1px solid var(--border)',
                    }}
                  />
                )}
                <h1 style={{ fontSize: '2rem', fontWeight: 700, margin: 0 }}>{restaurantTitle}</h1>
                {tableNumber && <Badge variant="success">Table {tableNumber}</Badge>}
              </div>
              {(storefront.short_description || storefront.description) && (
                <p style={{ color: 'var(--muted-foreground)', marginTop: 8, maxWidth: 680 }}>
                  {storefront.short_description || storefront.description}
                </p>
              )}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
                {storefront.cuisine_type && (
                  <Badge variant="outline">{storefront.cuisine_type}</Badge>
                )}
                {storefront.price_range && (
                  <Badge variant="outline">{storefront.price_range}</Badge>
                )}
                {storefront.active_branch && (
                  <Badge variant="primary" data-testid="active-branch-badge">
                    {storefront.active_branch.name}
                    {storefront.active_branch.city ? ` (${storefront.active_branch.city})` : ''}
                  </Badge>
                )}
                {storefront.active_branch?.public_phone_override && (
                  <Badge variant="outline">{storefront.active_branch.public_phone_override}</Badge>
                )}
                {effectiveServices.map((svc) => (
                  <Badge key={svc} variant="outline">
                    {svc.replace('_', ' ')}
                  </Badge>
                ))}
                {hasWeeklyHours && isOpenNow !== null && (
                  <Badge
                    variant={isOpenNow ? 'success' : 'outline'}
                    data-testid="open-status-badge"
                  >
                    {isOpenNow ? 'Open now' : 'Closed now'}
                  </Badge>
                )}
                {publicReviews && publicReviews.review_count > 0 && (
                  <Badge variant="primary" data-testid="rating-summary-badge">
                    ★ {Number(publicReviews.average_rating).toFixed(1)} (
                    {publicReviews.review_count})
                  </Badge>
                )}
                {hasWeeklyHours && (
                  <Badge variant="outline" data-testid="today-hours-badge">
                    {todayIntervals.length > 0
                      ? `Hours today: ${todayIntervals.map((iv) => `${iv.opens_at}-${iv.closes_at}`).join(', ')}`
                      : 'Closed today'}
                  </Badge>
                )}
              </div>
              {hasWeeklyHours && (
                <div style={{ marginTop: 10 }}>
                  <button
                    type="button"
                    onClick={() => setShowWeeklyHours((prev) => !prev)}
                    aria-expanded={showWeeklyHours}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: 0,
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--foreground)',
                      cursor: 'pointer',
                      textDecoration: 'underline',
                    }}
                  >
                    {showWeeklyHours ? 'Hide weekly hours' : 'View weekly hours'}
                  </button>
                  {showWeeklyHours && effectiveWeeklyHours && (
                    <div
                      data-testid="weekly-hours-panel"
                      style={{
                        marginTop: 8,
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        background: 'var(--background)',
                        display: 'grid',
                        gap: 4,
                        maxWidth: 420,
                        fontSize: 13,
                      }}
                    >
                      {weekdayNames.map((label, idx) => {
                        const intervals = effectiveWeeklyHours[String(idx)] ?? [];
                        return (
                          <div
                            key={label}
                            style={{ display: 'flex', justifyContent: 'space-between', gap: 16 }}
                          >
                            <span style={{ fontWeight: 500 }}>{label}</span>
                            <span style={{ color: 'var(--muted-foreground)' }}>
                              {intervals.length > 0
                                ? intervals
                                    .map((iv) => `${iv.opens_at} - ${iv.closes_at}`)
                                    .join(', ')
                                : 'Closed'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {(storefront.branches ?? []).length > 0 && (
              <div>
                <label
                  htmlFor="branch-select"
                  style={{
                    display: 'block',
                    fontSize: 12,
                    color: 'var(--muted-foreground)',
                    marginBottom: 4,
                  }}
                >
                  Location
                </label>
                <select
                  id="branch-select"
                  value={initialBranchSlug || storefront.active_branch?.slug || ''}
                  onChange={(e) => {
                    const next = e.target.value;
                    const url = new URL(window.location.href);
                    if (next) url.searchParams.set('branch', next);
                    else url.searchParams.delete('branch');
                    url.searchParams.delete('table');
                    url.searchParams.delete('tableId');
                    url.searchParams.delete('session');
                    window.location.href = url.toString();
                  }}
                  style={{
                    padding: '8px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--background)',
                    color: 'var(--foreground)',
                  }}
                >
                  <option value="">All / Main Location</option>
                  {(storefront.branches ?? []).map((b) => (
                    <option key={b.id} value={b.slug}>
                      {b.name} {b.city ? `(${b.city})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </header>

        {/* Menu Switcher + Search & Dietary Filters */}
        {menus.length > 0 && (
          <section style={{ marginBottom: 24, display: 'grid', gap: 14 }}>
            {menus.length > 1 && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {menus.map((menu, idx) => (
                  <button
                    key={menu.version_id}
                    type="button"
                    onClick={() => {
                      setSelectedMenuIdx(idx);
                      setSelectedCategoryTabId(null);
                    }}
                    style={{
                      padding: '8px 16px',
                      borderRadius: 999,
                      border: '1px solid var(--border)',
                      cursor: 'pointer',
                      fontWeight: 600,
                      background:
                        idx === selectedMenuIdx ? 'var(--brand-primary, #f97316)' : 'var(--card)',
                      color: idx === selectedMenuIdx ? '#ffffff' : 'var(--foreground)',
                    }}
                  >
                    {menu.snapshot.name}
                  </button>
                ))}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchQuery(val);
                  if (searchAnalyticsTimerRef.current) {
                    clearTimeout(searchAnalyticsTimerRef.current);
                  }
                  const trimmed = val.trim();
                  if (trimmed.length >= 3) {
                    searchAnalyticsTimerRef.current = setTimeout(() => {
                      sendAnalyticsEvent(storefront.public_slug, 'search_query', {
                        label_key: trimmed.slice(0, 40),
                      });
                    }, 500);
                  }
                }}
                placeholder="Search dishes, ingredients, or dietary tags..."
                aria-label="Search menu"
                style={{
                  flex: '1 1 260px',
                  padding: '10px 14px',
                  borderRadius: 10,
                  border: '1px solid var(--border)',
                  background: 'var(--card)',
                  color: 'var(--foreground)',
                }}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={availableOnly}
                  onChange={(e) => setAvailableOnly(e.target.checked)}
                />
                Available only
              </label>
              {allDietaryTags.length > 0 && (
                <select
                  value={dietaryFilter}
                  onChange={(e) => setDietaryFilter(e.target.value)}
                  aria-label="Filter by dietary tag"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
                    color: 'var(--foreground)',
                  }}
                >
                  <option value="ALL">All Dietary</option>
                  {allDietaryTags.map((tag) => (
                    <option key={tag} value={tag}>
                      {tag}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Category Jump Links / Tabs */}
            {categoryNavigation !== 'none' && filteredCategories.length > 1 && (
              <nav
                aria-label="Menu categories"
                style={{
                  display: 'flex',
                  gap: 8,
                  overflowX: 'auto',
                  padding: '6px 0',
                  position: categoryNavigation === 'sticky' ? 'sticky' : 'static',
                  top: 0,
                  zIndex: 10,
                  background: 'var(--background)',
                }}
              >
                {filteredCategories.map((cat, idx) => {
                  const isTabActive =
                    categoryNavigation === 'tabs' &&
                    cat.id === (selectedCategoryTabId ?? filteredCategories[0]?.id);
                  if (categoryNavigation === 'tabs') {
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryTabId(cat.id)}
                        aria-pressed={isTabActive}
                        style={{
                          padding: '6px 12px',
                          borderRadius: brandBorderRadius,
                          border: `1px solid ${isTabActive ? 'var(--brand-primary)' : 'var(--border)'}`,
                          fontSize: 13,
                          whiteSpace: 'nowrap',
                          cursor: 'pointer',
                          background: isTabActive ? 'var(--brand-primary)' : 'var(--card)',
                          color: isTabActive ? '#ffffff' : 'var(--foreground)',
                          fontWeight: isTabActive ? 600 : 400,
                        }}
                      >
                        {cat.name}
                      </button>
                    );
                  }
                  return (
                    <a
                      key={cat.id}
                      href={`#cat-${cat.id}`}
                      style={{
                        padding: '6px 12px',
                        borderRadius: brandBorderRadius,
                        border: '1px solid var(--border)',
                        fontSize: 13,
                        whiteSpace: 'nowrap',
                        textDecoration: 'none',
                        color: 'var(--foreground)',
                        fontWeight: idx === 0 ? 500 : 400,
                      }}
                    >
                      {cat.name}
                    </a>
                  );
                })}
              </nav>
            )}
          </section>
        )}

        {/* Menu Categories & Products */}
        {!activeMenu ? (
          <Card>
            <CardContent style={{ padding: 24 }}>
              <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                Menus are being prepared and will be published shortly.
              </p>
            </CardContent>
          </Card>
        ) : displayedCategories.length === 0 ? (
          <Card>
            <CardContent style={{ padding: 24 }}>
              <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                No dishes matched your current search or filter.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div style={{ display: 'grid', gap: 24 }}>
            {displayedCategories.map((category) => (
              <section key={category.id} id={`cat-${category.id}`}>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: 12 }}>
                  {category.name}
                </h2>
                <div
                  style={{
                    display: 'grid',
                    gap: 14,
                    gridTemplateColumns: isGridTemplate
                      ? `repeat(auto-fill, minmax(min(100%, ${desktopCols >= 4 ? '220px' : '260px'}), 1fr))`
                      : '1fr',
                  }}
                >
                  {(category.products ?? []).map((product) => {
                    const cardImgUrl = showItemImages
                      ? resolveMediaUrl(product.thumbnail_url || product.image_url)
                      : null;
                    return (
                      <Card
                        key={product.id}
                        style={{
                          transition: 'transform 120ms ease',
                          overflow: 'hidden',
                          borderRadius: brandBorderRadius,
                          boxShadow:
                            cardStyle === 'elevated'
                              ? '0 8px 24px rgba(15, 23, 42, 0.08)'
                              : undefined,
                        }}
                      >
                        {cardImgUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={cardImgUrl}
                            alt={product.alt_text || product.name}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            style={{
                              width: '100%',
                              aspectRatio: imageAspectRatio,
                              maxHeight: 200,
                              objectFit: 'cover',
                              display: 'block',
                            }}
                          />
                        )}
                        <CardHeader>
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: priceAlignment === 'left' ? 'column' : 'row',
                              justifyContent: 'space-between',
                              alignItems: 'flex-start',
                              gap: priceAlignment === 'left' ? 4 : 12,
                            }}
                          >
                            <CardTitle style={{ fontSize: '1.05rem', flex: 1 }}>
                              <button
                                type="button"
                                onClick={() => openProduct(product)}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 0,
                                  textAlign: 'left',
                                  cursor: 'pointer',
                                  color: 'inherit',
                                  font: 'inherit',
                                  width: '100%',
                                }}
                              >
                                {product.name}
                              </button>
                            </CardTitle>
                            {showPrices && (
                              <span
                                style={{
                                  fontWeight: 700,
                                  whiteSpace: 'nowrap',
                                  color: 'var(--brand-primary)',
                                }}
                              >
                                {formatMoney(
                                  product.base_price_minor,
                                  product.currency_code || currencyFallback,
                                  locale,
                                )}
                              </span>
                            )}
                          </div>
                        </CardHeader>
                        <CardContent>
                          {showDescriptions && product.short_description && (
                            <p
                              style={{
                                color: 'var(--muted-foreground)',
                                fontSize: 14,
                                marginTop: 0,
                                marginBottom: 10,
                              }}
                            >
                              {product.short_description}
                            </p>
                          )}
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <Badge variant={product.available ? 'success' : 'outline'}>
                              {product.available ? 'Available' : 'Sold Out'}
                            </Badge>
                            {showDietaryLabels &&
                              getDietaryTags(product).map((tag) => {
                                const upper = tag.toUpperCase();
                                const dietaryVariant =
                                  upper === 'VEGETARIAN' || upper === 'VEGAN'
                                    ? 'success'
                                    : upper === 'NON_VEG'
                                      ? 'warning'
                                      : 'outline';
                                return (
                                  <Badge key={tag} variant={dietaryVariant}>
                                    {tag}
                                  </Badge>
                                );
                              })}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}

        {publicPromos.length > 0 && (
          <section
            aria-label="Active promotions"
            style={{ marginTop: 28, display: 'flex', gap: 10, flexWrap: 'wrap' }}
          >
            {publicPromos.map((promo) => (
              <button
                key={promo.id}
                type="button"
                onClick={() => {
                  setPromoCodeInput(promo.code);
                  setPromoError(null);
                  if (cart && cart.items.length > 0) setCartOpen(true);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                }}
                title="Click to apply promo code at checkout"
              >
                <Badge variant="primary">
                  {promo.code} · {promo.title} (
                  {promo.discount_type === 'PERCENTAGE'
                    ? `${promo.discount_value / 100}% off`
                    : `${formatMoney(promo.discount_value, storefront.currency_code || currencyFallback, locale)} off`}
                  )
                </Badge>
              </button>
            ))}
          </section>
        )}

        {publicReviews && publicReviews.reviews.length > 0 && (
          <section aria-labelledby="customer-reviews-heading" style={{ marginTop: 40 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                marginBottom: 14,
              }}
            >
              <h2 id="customer-reviews-heading" style={{ margin: 0, fontSize: '1.25rem' }}>
                Customer Reviews
              </h2>
              <Badge variant="outline">
                ★ {Number(publicReviews.average_rating).toFixed(1)} across{' '}
                {publicReviews.review_count} review
                {publicReviews.review_count === 1 ? '' : 's'}
              </Badge>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: 14,
              }}
            >
              {publicReviews.reviews.slice(0, 6).map((rev) => (
                <Card key={rev.id}>
                  <CardContent style={{ padding: 16 }}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 6,
                      }}
                    >
                      <strong>{'★'.repeat(Math.max(1, Math.min(5, rev.rating)))}</strong>
                      {rev.is_verified_purchase && <Badge variant="success">Verified Order</Badge>}
                    </div>
                    {rev.title && (
                      <div style={{ fontWeight: 600, marginBottom: 4 }}>{rev.title}</div>
                    )}
                    {rev.comment && (
                      <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
                        {rev.comment}
                      </p>
                    )}
                    {rev.staff_reply && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: 8,
                          borderRadius: 6,
                          border: '1px solid var(--border)',
                          fontSize: 12,
                        }}
                      >
                        <strong>Restaurant reply:</strong> {rev.staff_reply}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Item Detail Modal */}
        {selectedProduct && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedProduct.name}
            onClick={() => setSelectedProduct(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 20,
              zIndex: 50,
            }}
          >
            <Card
              style={{ maxWidth: 520, width: '100%', maxHeight: '85vh', overflowY: 'auto' }}
              onClick={(e) => e.stopPropagation()}
            >
              <CardHeader>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                  <CardTitle>{selectedProduct.name}</CardTitle>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: '4px 10px',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    Close
                  </button>
                </div>
              </CardHeader>
              <CardContent style={{ display: 'grid', gap: 14 }}>
                {showItemImages &&
                  resolveMediaUrl(selectedProduct.image_url || selectedProduct.thumbnail_url) && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={resolveMediaUrl(
                        selectedProduct.image_url || selectedProduct.thumbnail_url,
                      )!}
                      alt={selectedProduct.alt_text || selectedProduct.name}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      style={{
                        width: '100%',
                        maxHeight: 220,
                        objectFit: 'cover',
                        borderRadius: 10,
                      }}
                    />
                  )}
                {showPrices && (
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    {formatMoney(
                      selectedProduct.base_price_minor,
                      selectedProduct.currency_code || currencyFallback,
                      locale,
                    )}
                  </div>
                )}
                {!selectedProduct.available && <Badge variant="destructive">Sold Out</Badge>}
                {(selectedProduct.description || selectedProduct.short_description) && (
                  <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                    {selectedProduct.description || selectedProduct.short_description}
                  </p>
                )}
                {formatAllergens(selectedProduct.allergens) && (
                  <div>
                    <strong style={{ fontSize: 13 }}>Allergens: </strong>
                    <span style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                      {formatAllergens(selectedProduct.allergens)}
                    </span>
                  </div>
                )}
                {(selectedProduct.variant_groups ?? []).map((vg) => {
                  const isMulti = vg.selection_type === 'multiple';
                  const chosen = selectedVariants[vg.id] ?? [];
                  return (
                    <fieldset
                      key={vg.id}
                      style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}
                    >
                      <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                        {vg.name}
                        {vg.is_required ? ' (Required)' : ''}
                      </legend>
                      {(vg.options ?? []).map((opt) => {
                        const checked = chosen.includes(opt.id);
                        return (
                          <label
                            key={opt.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '8px 10px',
                              border: checked
                                ? '1px solid var(--brand-primary, #f97316)'
                                : '1px solid var(--border)',
                              borderRadius: 8,
                              fontSize: 13,
                              cursor: 'pointer',
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <input
                                type={isMulti ? 'checkbox' : 'radio'}
                                name={`variant-group-${vg.id}`}
                                checked={checked}
                                onChange={(e) => {
                                  setCartMessage(null);
                                  setSelectedVariants((prev) => {
                                    const current = prev[vg.id] ?? [];
                                    if (!isMulti) {
                                      return { ...prev, [vg.id]: [opt.id] };
                                    }
                                    if (e.target.checked) {
                                      if (
                                        vg.max_selections &&
                                        current.length >= vg.max_selections
                                      ) {
                                        return prev;
                                      }
                                      return { ...prev, [vg.id]: [...current, opt.id] };
                                    }
                                    return {
                                      ...prev,
                                      [vg.id]: current.filter((id) => id !== opt.id),
                                    };
                                  });
                                }}
                              />
                              <span>{opt.name}</span>
                            </span>
                            {showPrices && (
                              <span>
                                {opt.explicit_price_minor != null ? (
                                  formatMoney(
                                    opt.explicit_price_minor,
                                    selectedProduct.currency_code || currencyFallback,
                                    locale,
                                  )
                                ) : (
                                  <>
                                    {opt.price_adjustment_minor >= 0 ? '+' : ''}
                                    {formatMoney(
                                      opt.price_adjustment_minor,
                                      selectedProduct.currency_code || currencyFallback,
                                      locale,
                                    )}
                                  </>
                                )}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </fieldset>
                  );
                })}
                {(selectedProduct.addon_groups ?? []).map((ag) => {
                  const chosen = selectedAddons[ag.id] ?? [];
                  const maxSel = ag.max_selections ?? ag.max_select ?? 0;
                  return (
                    <fieldset
                      key={ag.id}
                      style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}
                    >
                      <legend style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                        {ag.name}
                        {ag.is_required ? ' (Required)' : ''}
                        {maxSel > 0 ? ` · Max ${maxSel}` : ''}
                      </legend>
                      {(ag.options ?? []).map((opt) => {
                        const checked = chosen.includes(opt.id);
                        const atLimit = !checked && maxSel > 0 && chosen.length >= maxSel;
                        return (
                          <label
                            key={opt.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 8,
                              padding: '8px 10px',
                              border: checked
                                ? '1px solid var(--brand-primary, #f97316)'
                                : '1px solid var(--border)',
                              borderRadius: 8,
                              fontSize: 13,
                              cursor: atLimit ? 'not-allowed' : 'pointer',
                              opacity: atLimit ? 0.65 : 1,
                            }}
                          >
                            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={atLimit}
                                onChange={(e) => {
                                  setCartMessage(null);
                                  setSelectedAddons((prev) => {
                                    const current = prev[ag.id] ?? [];
                                    if (e.target.checked) {
                                      if (maxSel > 0 && current.length >= maxSel) return prev;
                                      return { ...prev, [ag.id]: [...current, opt.id] };
                                    }
                                    return {
                                      ...prev,
                                      [ag.id]: current.filter((id) => id !== opt.id),
                                    };
                                  });
                                }}
                              />
                              <span>{opt.name}</span>
                            </span>
                            {showPrices && (
                              <span>
                                +
                                {formatMoney(
                                  opt.price_minor,
                                  selectedProduct.currency_code || currencyFallback,
                                  locale,
                                )}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </fieldset>
                  );
                })}
                {activeBranchId && selectedProduct.available && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div>
                      <label
                        htmlFor="item-special-instructions"
                        style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}
                      >
                        Special instructions (optional)
                      </label>
                      <input
                        id="item-special-instructions"
                        type="text"
                        value={itemNotes}
                        onChange={(e) => setItemNotes(e.target.value)}
                        placeholder="e.g. Less spicy, extra basil"
                        maxLength={250}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        flexWrap: 'wrap',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${selectedProduct.name}`}
                          disabled={itemQuantity <= 1}
                          onClick={() => setItemQuantity((q) => Math.max(1, q - 1))}
                          style={{
                            minWidth: 32,
                            minHeight: 32,
                            border: '1px solid var(--border)',
                            borderRadius: 6,
                            background: 'transparent',
                            cursor: itemQuantity <= 1 ? 'not-allowed' : 'pointer',
                          }}
                        >
                          −
                        </button>
                        <output
                          aria-label={`Selected quantity for ${selectedProduct.name}`}
                          style={{ minWidth: 24, textAlign: 'center', fontWeight: 600 }}
                        >
                          {itemQuantity}
                        </output>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${selectedProduct.name}`}
                          disabled={itemQuantity >= 20}
                          onClick={() => setItemQuantity((q) => Math.min(20, q + 1))}
                          style={{
                            minWidth: 32,
                            minHeight: 32,
                            border: '1px solid var(--border)',
                            borderRadius: 6,
                            background: 'transparent',
                            cursor: itemQuantity >= 20 ? 'not-allowed' : 'pointer',
                          }}
                        >
                          +
                        </button>
                      </div>
                      {showPrices && (
                        <div style={{ fontWeight: 700, fontSize: 15 }}>
                          Total:{' '}
                          {formatMoney(
                            modalPricing.totalMinor,
                            selectedProduct.currency_code || currencyFallback,
                            locale,
                          )}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={addBusy}
                      onClick={async () => {
                        if (addBusy) return;
                        for (const vg of selectedProduct.variant_groups ?? []) {
                          const chosenCount = (selectedVariants[vg.id] ?? []).length;
                          const minRequired = vg.min_selections ?? (vg.is_required ? 1 : 0);
                          if (chosenCount < minRequired) {
                            setModalError(
                              `Please select at least ${minRequired} option for ${vg.name}.`,
                            );
                            return;
                          }
                        }
                        for (const ag of selectedProduct.addon_groups ?? []) {
                          const chosenCount = (selectedAddons[ag.id] ?? []).length;
                          const minRequired =
                            ag.min_selections ?? ag.min_select ?? (ag.is_required ? 1 : 0);
                          if (chosenCount < minRequired) {
                            setModalError(
                              `Please select at least ${minRequired} option for ${ag.name}.`,
                            );
                            return;
                          }
                        }
                        const variantOptionIds = Object.values(selectedVariants).flat();
                        const addonSelections = Object.values(selectedAddons)
                          .flat()
                          .map((addonId) => ({ addon_id: addonId, quantity: 1 }));
                        const trimmedNotes = itemNotes.trim();
                        setAddBusy(true);
                        setModalError(null);
                        try {
                          let cid = cart?.id;
                          let tok = guestToken;
                          if (!cid) {
                            const created = await orderingApi.createCart(activeBranchId);
                            cid = created.data.cart_id;
                            tok = created.data.guest_token;
                            setGuestToken(tok);
                          }
                          const added = await orderingApi.addCartItem(cid, tok, {
                            product_id: selectedProduct.id,
                            quantity: itemQuantity,
                            ...(variantOptionIds.length > 0
                              ? { variant_option_ids: variantOptionIds }
                              : {}),
                            ...(addonSelections.length > 0
                              ? { addon_selections: addonSelections }
                              : {}),
                            ...(trimmedNotes ? { special_instructions: trimmedNotes } : {}),
                          });
                          setCart(added.data.cart);
                          setCartAnnouncement(
                            formatCartAnnouncement('added', selectedProduct.name, itemQuantity),
                          );
                          setSelectedProduct(null);
                          setCartOpen(true);
                        } catch (err) {
                          setModalError(
                            err instanceof Error ? err.message : 'Unable to add item to cart.',
                          );
                        } finally {
                          setAddBusy(false);
                        }
                      }}
                      style={{
                        padding: '10px 16px',
                        borderRadius: 10,
                        border: 'none',
                        fontWeight: 700,
                        cursor: addBusy ? 'wait' : 'pointer',
                        background: 'var(--brand-primary, #f97316)',
                        color: '#fff',
                      }}
                    >
                      {addBusy ? 'Adding...' : 'Add to Order'}
                    </button>
                  </div>
                )}
                {!activeBranchId && (
                  <Alert variant="info">
                    Online ordering requires an active restaurant location.
                  </Alert>
                )}
                {activeBranchId && !selectedProduct.available && (
                  <Alert variant="info">This item is currently sold out.</Alert>
                )}
                {modalError && <Alert variant="destructive">{modalError}</Alert>}
              </CardContent>
            </Card>
          </div>
        )}

        {cart && cart.items.length > 0 && (
          <div
            style={{
              position: 'fixed',
              bottom: 20,
              right: 20,
              zIndex: 45,
            }}
          >
            <button
              type="button"
              onClick={() => setCartOpen((prev) => !prev)}
              style={{
                padding: '12px 18px',
                borderRadius: 999,
                border: 'none',
                fontWeight: 700,
                cursor: 'pointer',
                background: 'var(--brand-primary, #f97316)',
                color: '#fff',
                boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
              }}
            >
              Cart ({cart.items.reduce((acc, i) => acc + i.quantity, 0)}) ·{' '}
              {formatMoney(cart.totals.grand_total_minor, cart.currency_code, locale)}
            </button>
          </div>
        )}

        {cartOpen && cart && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Your Order Cart"
            onClick={() => setCartOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.45)',
              display: 'flex',
              justifyContent: 'flex-end',
              zIndex: 55,
            }}
          >
            <Card
              style={{
                width: '100%',
                maxWidth: 420,
                height: '100%',
                overflowY: 'auto',
                borderRadius: 0,
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <CardHeader>
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <CardTitle>Your Order</CardTitle>
                  <button
                    type="button"
                    onClick={() => setCartOpen(false)}
                    style={{
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: '4px 10px',
                      background: 'transparent',
                      cursor: 'pointer',
                    }}
                  >
                    Close
                  </button>
                </div>
              </CardHeader>
              <CardContent style={{ display: 'grid', gap: 12 }}>
                {cart.items.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                    Your cart is empty. Browse the menu to add items.
                  </p>
                ) : (
                  <>
                    {cart.items.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          paddingBottom: 8,
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>
                            {item.quantity} × {item.product_name}
                          </div>
                          {item.special_instructions && (
                            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                              Note: {item.special_instructions}
                            </div>
                          )}
                          <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                            {formatMoney(item.line_total_minor, cart.currency_code, locale)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            aria-label={`Decrease quantity of ${item.product_name}`}
                            disabled={item.quantity <= 1 || Boolean(busyCartItemIds[item.id])}
                            onClick={async () => {
                              setCartMessage(null);
                              setBusyCartItemIds((prev) => ({ ...prev, [item.id]: true }));
                              try {
                                const nextQty = item.quantity - 1;
                                const updated = await orderingApi.updateCartItem(
                                  cart.id,
                                  item.id,
                                  guestToken,
                                  nextQty,
                                );
                                setCart(updated.data);
                                setCartAnnouncement(
                                  formatCartAnnouncement('updated', item.product_name, nextQty),
                                );
                              } catch (err) {
                                setCartMessage(
                                  err instanceof Error ? err.message : 'Unable to update quantity.',
                                );
                              } finally {
                                setBusyCartItemIds((prev) => ({ ...prev, [item.id]: false }));
                              }
                            }}
                            style={{
                              minWidth: 32,
                              minHeight: 32,
                              border: '1px solid var(--border)',
                              borderRadius: 6,
                              background: 'transparent',
                              cursor:
                                item.quantity <= 1 || busyCartItemIds[item.id]
                                  ? 'not-allowed'
                                  : 'pointer',
                            }}
                          >
                            −
                          </button>
                          <output
                            aria-label={`Quantity of ${item.product_name}`}
                            style={{ minWidth: 20, textAlign: 'center', fontWeight: 600 }}
                          >
                            {item.quantity}
                          </output>
                          <button
                            type="button"
                            aria-label={`Increase quantity of ${item.product_name}`}
                            disabled={item.quantity >= 50 || Boolean(busyCartItemIds[item.id])}
                            onClick={async () => {
                              setCartMessage(null);
                              setBusyCartItemIds((prev) => ({ ...prev, [item.id]: true }));
                              try {
                                const nextQty = item.quantity + 1;
                                const updated = await orderingApi.updateCartItem(
                                  cart.id,
                                  item.id,
                                  guestToken,
                                  nextQty,
                                );
                                setCart(updated.data);
                                setCartAnnouncement(
                                  formatCartAnnouncement('updated', item.product_name, nextQty),
                                );
                              } catch (err) {
                                setCartMessage(
                                  err instanceof Error ? err.message : 'Unable to update quantity.',
                                );
                              } finally {
                                setBusyCartItemIds((prev) => ({ ...prev, [item.id]: false }));
                              }
                            }}
                            style={{
                              minWidth: 32,
                              minHeight: 32,
                              border: '1px solid var(--border)',
                              borderRadius: 6,
                              background: 'transparent',
                              cursor:
                                item.quantity >= 50 || busyCartItemIds[item.id]
                                  ? 'not-allowed'
                                  : 'pointer',
                            }}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${item.product_name} from cart`}
                            disabled={Boolean(busyCartItemIds[item.id])}
                            onClick={async () => {
                              setCartMessage(null);
                              setBusyCartItemIds((prev) => ({ ...prev, [item.id]: true }));
                              try {
                                const updated = await orderingApi.removeCartItem(
                                  cart.id,
                                  item.id,
                                  guestToken,
                                );
                                setCart(updated.data);
                                setCartAnnouncement(
                                  formatCartAnnouncement('removed', item.product_name),
                                );
                              } catch (err) {
                                setCartMessage(
                                  err instanceof Error ? err.message : 'Unable to remove item.',
                                );
                              } finally {
                                setBusyCartItemIds((prev) => ({ ...prev, [item.id]: false }));
                              }
                            }}
                            style={{
                              border: '1px solid var(--border)',
                              borderRadius: 6,
                              padding: '4px 8px',
                              background: 'transparent',
                              cursor: 'pointer',
                              fontSize: 12,
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    <div
                      style={{
                        display: 'grid',
                        gap: 6,
                        padding: 10,
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    >
                      <label
                        htmlFor="checkout-promo-code"
                        style={{ fontSize: 13, fontWeight: 600 }}
                      >
                        Promo code (optional)
                      </label>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <input
                          id="checkout-promo-code"
                          type="text"
                          placeholder="WELCOME10"
                          value={promoCodeInput}
                          onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                          style={{
                            flex: 1,
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: '1px solid var(--border)',
                          }}
                        />
                        <button
                          type="button"
                          disabled={promoBusy || !promoCodeInput.trim()}
                          onClick={async () => {
                            if (!promoCodeInput.trim()) return;
                            setPromoBusy(true);
                            setPromoError(null);
                            try {
                              const resp = await fetch(
                                `${apiConfig.baseUrl}/public/restaurants/${encodeURIComponent(storefront.public_slug)}/promotions/validate`,
                                {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    code: promoCodeInput.trim(),
                                    order_subtotal_minor: cart.totals.subtotal_minor,
                                    order_channel: orderType,
                                  }),
                                },
                              );
                              const json = (await resp.json()) as {
                                data?: { code: string; title: string; discount_minor: number };
                                detail?: string;
                                error?: { message?: string };
                              };
                              if (!resp.ok || !json.data) {
                                setAppliedPromo(null);
                                setPromoError(
                                  json.detail || json.error?.message || 'Invalid promo code.',
                                );
                              } else {
                                setAppliedPromo({
                                  code: json.data.code,
                                  title: json.data.title,
                                  discount_minor: json.data.discount_minor,
                                });
                              }
                            } catch {
                              setPromoError('Unable to validate promo code.');
                            } finally {
                              setPromoBusy(false);
                            }
                          }}
                          style={{
                            padding: '8px 14px',
                            borderRadius: 8,
                            border: '1px solid var(--border)',
                            background: 'transparent',
                            cursor: 'pointer',
                            fontWeight: 600,
                          }}
                        >
                          {promoBusy ? '...' : 'Apply'}
                        </button>
                        {appliedPromo && (
                          <button
                            type="button"
                            onClick={() => {
                              setAppliedPromo(null);
                              setPromoCodeInput('');
                              setPromoError(null);
                            }}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 8,
                              border: '1px solid var(--border)',
                              background: 'transparent',
                              cursor: 'pointer',
                            }}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      {promoError && (
                        <span style={{ fontSize: 12, color: '#dc2626' }}>{promoError}</span>
                      )}
                      {appliedPromo && (
                        <span style={{ fontSize: 12, color: '#15803d', fontWeight: 600 }}>
                          Applied {appliedPromo.code} (−
                          {formatMoney(appliedPromo.discount_minor, cart.currency_code, locale)})
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>
                      {appliedPromo ? (
                        <>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 400,
                              color: 'var(--muted-foreground)',
                            }}
                          >
                            Subtotal:{' '}
                            {formatMoney(cart.totals.grand_total_minor, cart.currency_code, locale)}{' '}
                            · Discount: −
                            {formatMoney(appliedPromo.discount_minor, cart.currency_code, locale)}
                          </div>
                          Total:{' '}
                          {formatMoney(
                            Math.max(
                              0,
                              cart.totals.grand_total_minor - appliedPromo.discount_minor,
                            ),
                            cart.currency_code,
                            locale,
                          )}
                        </>
                      ) : (
                        <>
                          Total:{' '}
                          {formatMoney(cart.totals.grand_total_minor, cart.currency_code, locale)}
                        </>
                      )}
                    </div>
                    {availableOrderTypes.length > 1 && (
                      <fieldset
                        style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}
                      >
                        <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                          Order Type
                        </legend>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {availableOrderTypes.map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              aria-pressed={orderType === mode}
                              onClick={() => {
                                setCartMessage(null);
                                setOrderType(mode);
                              }}
                              style={{
                                padding: '6px 12px',
                                borderRadius: 8,
                                border:
                                  orderType === mode
                                    ? '1px solid var(--brand-primary, #f97316)'
                                    : '1px solid var(--border)',
                                background:
                                  orderType === mode
                                    ? 'var(--brand-primary, #f97316)'
                                    : 'transparent',
                                color: orderType === mode ? '#fff' : 'var(--foreground)',
                                fontWeight: 600,
                                fontSize: 13,
                                cursor: 'pointer',
                              }}
                            >
                              {mode === 'DINE_IN'
                                ? tableNumber
                                  ? `Dine-In (Table ${tableNumber})`
                                  : 'Dine-In'
                                : mode === 'DELIVERY'
                                  ? 'Delivery'
                                  : 'Takeaway'}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    )}
                    <label
                      htmlFor="takeaway-customer-name"
                      style={{ fontSize: 13, fontWeight: 600 }}
                    >
                      {orderType === 'DINE_IN'
                        ? 'Guest name for table service'
                        : orderType === 'DELIVERY'
                          ? 'Recipient name'
                          : 'Customer name for takeaway pickup'}
                    </label>
                    <input
                      id="takeaway-customer-name"
                      type="text"
                      placeholder={
                        orderType === 'TAKEAWAY' ? 'Your name for takeaway pickup' : 'Your name'
                      }
                      aria-label="Customer name for order"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    />
                    <label
                      htmlFor="checkout-customer-phone"
                      style={{ fontSize: 13, fontWeight: 600 }}
                    >
                      Phone number {orderType === 'DELIVERY' ? '(required)' : '(optional)'}
                    </label>
                    <input
                      id="checkout-customer-phone"
                      type="tel"
                      placeholder="+91 9876543210"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    />
                    {orderType === 'DELIVERY' && (
                      <>
                        <label
                          htmlFor="delivery-address-line1"
                          style={{ fontSize: 13, fontWeight: 600 }}
                        >
                          Delivery street address
                        </label>
                        <input
                          id="delivery-address-line1"
                          type="text"
                          placeholder="123 MG Road, Apt 4B"
                          value={deliveryAddress1}
                          onChange={(e) => setDeliveryAddress1(e.target.value)}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 8,
                            border: '1px solid var(--border)',
                          }}
                        />
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <div style={{ flex: '1 1 140px', display: 'grid', gap: 4 }}>
                            <label
                              htmlFor="delivery-city"
                              style={{ fontSize: 13, fontWeight: 600 }}
                            >
                              City
                            </label>
                            <input
                              id="delivery-city"
                              type="text"
                              placeholder="Bengaluru"
                              value={deliveryCity}
                              onChange={(e) => setDeliveryCity(e.target.value)}
                              style={{
                                padding: '10px 12px',
                                borderRadius: 8,
                                border: '1px solid var(--border)',
                              }}
                            />
                          </div>
                          <div style={{ flex: '1 1 110px', display: 'grid', gap: 4 }}>
                            <label
                              htmlFor="delivery-postal"
                              style={{ fontSize: 13, fontWeight: 600 }}
                            >
                              Postal code
                            </label>
                            <input
                              id="delivery-postal"
                              type="text"
                              placeholder="560001"
                              value={deliveryPostalCode}
                              onChange={(e) => setDeliveryPostalCode(e.target.value)}
                              style={{
                                padding: '10px 12px',
                                borderRadius: 8,
                                border: '1px solid var(--border)',
                              }}
                            />
                          </div>
                        </div>
                      </>
                    )}
                    <label htmlFor="checkout-order-notes" style={{ fontSize: 13, fontWeight: 600 }}>
                      Order notes (optional)
                    </label>
                    <input
                      id="checkout-order-notes"
                      type="text"
                      placeholder="Cutlery, allergies, or arrival notes"
                      maxLength={500}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                      }}
                    />
                    <label
                      htmlFor="checkout-payment-method"
                      style={{ fontSize: 13, fontWeight: 600 }}
                    >
                      Payment method
                    </label>
                    {onlinePaymentsEnabled ? (
                      <select
                        id="checkout-payment-method"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'razorpay')}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          background: 'var(--background)',
                          color: 'var(--foreground)',
                        }}
                      >
                        <option value="cash">Pay at restaurant (Cash / Counter)</option>
                        <option value="razorpay">
                          {paymentGatewayMode === 'sandbox'
                            ? 'Pay online (Razorpay — Test Mode)'
                            : 'Pay online (Razorpay)'}
                        </option>
                      </select>
                    ) : (
                      <p
                        id="checkout-payment-method"
                        style={{
                          margin: 0,
                          padding: '10px 12px',
                          borderRadius: 8,
                          border: '1px solid var(--border)',
                          fontSize: 13,
                          color: 'var(--muted-foreground)',
                        }}
                      >
                        Pay at restaurant (Cash / UPI accepted by staff at the counter or table).
                      </p>
                    )}
                    {cartMessage && <Alert variant="destructive">{cartMessage}</Alert>}
                    <button
                      type="button"
                      disabled={checkoutBusy || cart.items.length === 0}
                      onClick={async () => {
                        if (
                          orderType === 'DELIVERY' &&
                          (!customerPhone.trim() ||
                            !deliveryAddress1.trim() ||
                            !deliveryCity.trim())
                        ) {
                          setCartMessage(
                            'Please provide phone number, street address, and city for delivery.',
                          );
                          return;
                        }
                        setCheckoutBusy(true);
                        setCartMessage(null);
                        try {
                          const cartKey = `${cart.id}:${cart.totals.grand_total_minor}:${orderType}:${appliedPromo?.code || ''}`;
                          if (
                            !checkoutIdemKeyRef.current ||
                            checkoutIdemKeyRef.current.cartKey !== cartKey
                          ) {
                            checkoutIdemKeyRef.current = { cartKey, key: crypto.randomUUID() };
                          }
                          const idemKey = checkoutIdemKeyRef.current.key;
                          const res = await orderingApi.submitCheckout(idemKey, guestToken, {
                            cart_id: cart.id,
                            order_type: orderType,
                            customer_name: customerName.trim() || 'Guest',
                            ...(customerPhone.trim()
                              ? { customer_phone: customerPhone.trim() }
                              : {}),
                            ...(orderNotes.trim() ? { customer_notes: orderNotes.trim() } : {}),
                            ...(appliedPromo ? { promotion_code: appliedPromo.code } : {}),
                            ...(orderType === 'DINE_IN'
                              ? {
                                  table_id: tableId,
                                  dining_session_id: diningSessionId,
                                }
                              : {}),
                            ...(orderType === 'DELIVERY'
                              ? {
                                  delivery_address: {
                                    recipient_name: customerName.trim() || 'Guest',
                                    recipient_phone: customerPhone.trim(),
                                    address_line_1: deliveryAddress1.trim(),
                                    city: deliveryCity.trim(),
                                    ...(deliveryPostalCode.trim()
                                      ? { postal_code: deliveryPostalCode.trim() }
                                      : {}),
                                  },
                                }
                              : {}),
                          });
                          let externalCheckoutUrl: string | null = null;
                          let paymentInitFailed = false;
                          if (paymentMethod === 'razorpay' && onlinePaymentsEnabled) {
                            try {
                              const payRes = await fetch(
                                `${apiConfig.baseUrl}/orders/${res.data.order_id}/payments`,
                                {
                                  method: 'POST',
                                  headers: {
                                    'Content-Type': 'application/json',
                                    'Idempotency-Key': crypto.randomUUID(),
                                    ...(guestToken ? { 'X-Guest-Token': guestToken } : {}),
                                    'X-Tracking-Token': res.data.tracking_token,
                                  },
                                  body: JSON.stringify({
                                    method_category: 'ONLINE',
                                    provider: 'razorpay',
                                    return_url: `${window.location.origin}/orders/${res.data.order_id}?token=${encodeURIComponent(res.data.tracking_token)}`,
                                  }),
                                },
                              );
                              if (payRes.ok) {
                                const payJson = (await payRes.json()) as {
                                  data?: { checkout_url?: string | null };
                                };
                                const rawCheckoutUrl = payJson?.data?.checkout_url;
                                if (rawCheckoutUrl) {
                                  const parsed = new URL(rawCheckoutUrl);
                                  if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                                    externalCheckoutUrl = parsed.toString();
                                  }
                                }
                              } else {
                                paymentInitFailed = true;
                              }
                            } catch {
                              paymentInitFailed = true;
                            }
                          }
                          checkoutIdemKeyRef.current = null;
                          if (typeof window !== 'undefined') {
                            window.sessionStorage.removeItem(cartStorageKey);
                          }
                          window.location.href =
                            externalCheckoutUrl ??
                            `/orders/${res.data.order_id}?token=${encodeURIComponent(res.data.tracking_token)}${paymentInitFailed ? '&paymentError=init_failed' : ''}`;
                        } catch (err) {
                          setCartMessage(
                            err instanceof Error ? err.message : 'Checkout submission failed.',
                          );
                        } finally {
                          setCheckoutBusy(false);
                        }
                      }}
                      style={{
                        padding: '12px 16px',
                        borderRadius: 10,
                        border: 'none',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: 'var(--brand-primary, #f97316)',
                        color: '#fff',
                      }}
                    >
                      {checkoutBusy
                        ? 'Submitting...'
                        : orderType === 'DINE_IN'
                          ? 'Place Dine-In Order'
                          : orderType === 'DELIVERY'
                            ? 'Place Delivery Order'
                            : 'Place Takeaway Order'}
                    </button>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}
        <LiveRegion message={cartAnnouncement} />
      </Container>
    </div>
  );
}
