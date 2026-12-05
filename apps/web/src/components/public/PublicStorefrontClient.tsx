'use client';

import React, { useEffect, useMemo, useState } from 'react';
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
import { orderingApi, type CartSummaryDTO } from '@/services/ordering-api';

export interface PublicProductVariantOption {
  id: string;
  name: string;
  price_adjustment_minor: number;
}

export interface PublicProductVariantGroup {
  id: string;
  name: string;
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
  min_select?: number;
  max_select?: number;
  options?: PublicProductAddonOption[];
}

export interface PublicProduct {
  id: string;
  name: string;
  short_description?: string | null;
  description?: string | null;
  base_price_minor: number;
  currency_code: string;
  available: boolean;
  dietary_tags?: string[];
  allergens?: string[];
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
    background_color?: string;
    text_color?: string;
    font_family?: string;
    logo_url?: string | null;
    cover_image_url?: string | null;
  };
  appearance?: {
    template_id?: string;
    layout_mode?: string;
    show_prices?: boolean;
    show_descriptions?: boolean;
  };
  localization?: {
    default_language?: string;
    currency_code?: string;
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
    address_line_1?: string | null;
    city?: string | null;
  } | null;
  menus?: PublicMenuSnapshot[];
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
    });
  } catch {
    // Non-blocking analytics
  }
}

export function PublicStorefrontClient({
  storefront,
  tableNumber,
  initialBranchSlug,
}: {
  storefront: PublicStorefrontData;
  tableNumber?: string;
  initialBranchSlug?: string;
}) {
  const menus = useMemo(() => storefront.menus ?? [], [storefront.menus]);
  const [selectedMenuIdx, setSelectedMenuIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [dietaryFilter, setDietaryFilter] = useState<string>('ALL');
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);
  const [cart, setCart] = useState<CartSummaryDTO | null>(null);
  const [guestToken, setGuestToken] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [cartMessage, setCartMessage] = useState<string | null>(null);
  const [cartAnnouncement, setCartAnnouncement] = useState('');

  const openProduct = (product: PublicProduct) => {
    setCartMessage(null);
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
  const templateId = storefront.appearance?.template_id || 'modern';
  const currencyFallback =
    storefront.localization?.currency_code || storefront.currency_code || 'INR';
  const locale = storefront.localization?.default_language || 'en-US';
  const restaurantTitle =
    storefront.display_name || storefront.public_name || storefront.public_slug;

  useEffect(() => {
    sendAnalyticsEvent(storefront.public_slug, 'menu_view', {
      branch_id: storefront.active_branch?.id,
    });
  }, [storefront.public_slug, storefront.active_branch?.id]);

  const allDietaryTags = useMemo(() => {
    const tags = new Set<string>();
    for (const menu of menus) {
      for (const cat of menu.snapshot.categories ?? []) {
        for (const prod of cat.products ?? []) {
          for (const tag of prod.dietary_tags ?? []) {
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
          if (dietaryFilter !== 'ALL') {
            const tags = (prod.dietary_tags ?? []).map((t) => t.toLowerCase());
            if (!tags.includes(dietaryFilter.toLowerCase())) return false;
          }
          if (!q) return true;
          const haystack = [
            prod.name,
            prod.short_description ?? '',
            prod.description ?? '',
            ...(prod.dietary_tags ?? []),
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });
        return { ...cat, products };
      })
      .filter((cat) => cat.products.length > 0);
  }, [activeMenu, searchQuery, availableOnly, dietaryFilter]);

  const isGridTemplate = templateId === 'grid' || templateId === 'modern';

  return (
    <div
      className="restaurant-theme"
      style={
        {
          '--brand-primary': storefront.branding?.primary_color || '#f97316',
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '2rem', fontWeight: 700, margin: 0 }}>{restaurantTitle}</h1>
                <Badge variant="outline">{templateId.toUpperCase()}</Badge>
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
                {(storefront.enabled_services ?? []).map((svc) => (
                  <Badge key={svc} variant="outline">
                    {svc.replace('_', ' ')}
                  </Badge>
                ))}
              </div>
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
                    onClick={() => setSelectedMenuIdx(idx)}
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
                  if (val.trim().length >= 3) {
                    sendAnalyticsEvent(storefront.public_slug, 'search_query', {
                      label_key: val.trim().slice(0, 40),
                    });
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

            {/* Category Jump Links */}
            {filteredCategories.length > 1 && (
              <nav
                aria-label="Menu categories"
                style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}
              >
                {filteredCategories.map((cat) => (
                  <a
                    key={cat.id}
                    href={`#cat-${cat.id}`}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: '1px solid var(--border)',
                      fontSize: 13,
                      whiteSpace: 'nowrap',
                      textDecoration: 'none',
                      color: 'var(--foreground)',
                    }}
                  >
                    {cat.name}
                  </a>
                ))}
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
        ) : filteredCategories.length === 0 ? (
          <Card>
            <CardContent style={{ padding: 24 }}>
              <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                No dishes matched your current search or filter.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div style={{ display: 'grid', gap: 24 }}>
            {filteredCategories.map((category) => (
              <section key={category.id} id={`cat-${category.id}`}>
                <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: 12 }}>
                  {category.name}
                </h2>
                <div
                  style={{
                    display: 'grid',
                    gap: 14,
                    gridTemplateColumns: isGridTemplate
                      ? 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))'
                      : '1fr',
                  }}
                >
                  {(category.products ?? []).map((product) => (
                    <Card
                      key={product.id}
                      style={{
                        transition: 'transform 120ms ease',
                      }}
                    >
                      <CardHeader>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-start',
                            gap: 12,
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
                          <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {formatMoney(
                              product.base_price_minor,
                              product.currency_code || currencyFallback,
                              locale,
                            )}
                          </span>
                        </div>
                      </CardHeader>
                      <CardContent>
                        {product.short_description && (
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
                          {(product.dietary_tags ?? []).map((tag) => (
                            <Badge key={tag} variant="outline">
                              {tag}
                            </Badge>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            ))}
          </div>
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
                <div style={{ fontSize: 18, fontWeight: 700 }}>
                  {formatMoney(
                    selectedProduct.base_price_minor,
                    selectedProduct.currency_code || currencyFallback,
                    locale,
                  )}
                </div>
                {(selectedProduct.description || selectedProduct.short_description) && (
                  <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                    {selectedProduct.description || selectedProduct.short_description}
                  </p>
                )}
                {(selectedProduct.allergens ?? []).length > 0 && (
                  <div>
                    <strong style={{ fontSize: 13 }}>Allergens: </strong>
                    <span style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                      {(selectedProduct.allergens ?? []).join(', ')}
                    </span>
                  </div>
                )}
                {(selectedProduct.variant_groups ?? []).map((vg) => (
                  <div key={vg.id}>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{vg.name}</div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {(vg.options ?? []).map((opt) => (
                        <div
                          key={opt.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '6px 10px',
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            fontSize: 13,
                          }}
                        >
                          <div style={{ display: 'flex', gap: 6 }}>
                            <span>{opt.name}</span>
                          </div>
                          <span>
                            {opt.price_adjustment_minor >= 0 ? '+' : ''}
                            {formatMoney(
                              opt.price_adjustment_minor,
                              selectedProduct.currency_code || currencyFallback,
                              locale,
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {(selectedProduct.addon_groups ?? []).map((ag) => (
                  <div key={ag.id}>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{ag.name}</div>
                    <div style={{ display: 'grid', gap: 6 }}>
                      {(ag.options ?? []).map((opt) => (
                        <div
                          key={opt.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '6px 10px',
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            fontSize: 13,
                          }}
                        >
                          <div style={{ display: 'flex', gap: 6 }}>
                            <span>{opt.name}</span>
                          </div>
                          <span>
                            +
                            {formatMoney(
                              opt.price_minor,
                              selectedProduct.currency_code || currencyFallback,
                              locale,
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                {activeBranchId && selectedProduct.available && (
                  <button
                    type="button"
                    disabled={addBusy}
                    onClick={async () => {
                      if (addBusy) return;
                      setAddBusy(true);
                      setCartMessage(null);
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
                          quantity: 1,
                        });
                        setCart(added.data.cart);
                        setCartAnnouncement(
                          formatCartAnnouncement('added', selectedProduct.name, 1),
                        );
                        setSelectedProduct(null);
                        setCartOpen(true);
                      } catch (err) {
                        setCartMessage(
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
                )}
                {cartMessage && <Alert variant="destructive">{cartMessage}</Alert>}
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
                      <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                        {formatMoney(item.line_total_minor, cart.currency_code, locale)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        aria-label={`Decrease quantity of ${item.product_name}`}
                        disabled={item.quantity <= 1}
                        onClick={async () => {
                          setCartMessage(null);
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
                          }
                        }}
                        style={{
                          minWidth: 32,
                          minHeight: 32,
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          background: 'transparent',
                          cursor: item.quantity <= 1 ? 'not-allowed' : 'pointer',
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
                        onClick={async () => {
                          setCartMessage(null);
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
                          }
                        }}
                        style={{
                          minWidth: 32,
                          minHeight: 32,
                          border: '1px solid var(--border)',
                          borderRadius: 6,
                          background: 'transparent',
                          cursor: 'pointer',
                        }}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.product_name} from cart`}
                        onClick={async () => {
                          setCartMessage(null);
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
                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  Total: {formatMoney(cart.totals.grand_total_minor, cart.currency_code, locale)}
                </div>
                <label htmlFor="takeaway-customer-name" style={{ fontSize: 13, fontWeight: 600 }}>
                  Customer name for takeaway pickup
                </label>
                <input
                  id="takeaway-customer-name"
                  type="text"
                  placeholder="Your name for takeaway pickup"
                  aria-label="Customer name for takeaway pickup"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                  }}
                />
                {cartMessage && <Alert variant="destructive">{cartMessage}</Alert>}
                <button
                  type="button"
                  disabled={checkoutBusy || cart.items.length === 0}
                  onClick={async () => {
                    setCheckoutBusy(true);
                    setCartMessage(null);
                    try {
                      const idemKey = crypto.randomUUID();
                      const res = await orderingApi.submitCheckout(idemKey, guestToken, {
                        cart_id: cart.id,
                        order_type: 'TAKEAWAY',
                        customer_name: customerName.trim() || 'Guest',
                      });
                      window.location.href = `/orders/${res.data.order_id}?token=${encodeURIComponent(res.data.tracking_token)}`;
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
                  {checkoutBusy ? 'Submitting...' : 'Place Takeaway Order'}
                </button>
              </CardContent>
            </Card>
          </div>
        )}
        <LiveRegion message={cartAnnouncement} />
      </Container>
    </div>
  );
}
