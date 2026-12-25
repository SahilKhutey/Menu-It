'use client';

import { useState, type CSSProperties } from 'react';
import { resolveBorderRadiusCss } from '@menu-it/theme-engine';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@menu-it/ui';
import { resolveMediaUrl } from '@/lib/format';
import type { MenuAppearanceDTO } from '@/services/restaurant-config-api';

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type PreviewTheme = 'light' | 'dark';

export interface PreviewMenuItem {
  id?: string;
  name: string;
  price: string;
  description?: string | null;
  dietary?: string[];
  image_url?: string | null;
}

export interface PreviewMenuCategory {
  id?: string;
  name: string;
  items: PreviewMenuItem[];
}

export interface LivePreviewPanelProps {
  restaurantName: string;
  description?: string | null;
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: string;
  borderRadius?: string | null;
  logoUrl?: string | null;
  coverImageUrl?: string | null;
  appearance: MenuAppearanceDTO;
  categories?: PreviewMenuCategory[];
}

const DEVICE_WIDTHS: Record<PreviewDevice, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '375px',
};

const DEFAULT_PREVIEW_CATEGORIES: PreviewMenuCategory[] = [
  {
    id: 'signatures',
    name: 'Signature Plates',
    items: [
      {
        id: '1',
        name: 'Saffron Paneer Tikka',
        price: '₹320',
        description: 'Char-grilled artisanal cottage cheese glazed in saffron butter.',
        dietary: ['VEGETARIAN'],
      },
      {
        id: '2',
        name: 'Artisanal Cold Brew',
        price: '₹180',
        description: 'Slow-steeped single-estate Arabica with roasted chicory.',
        dietary: ['VEGAN', 'GLUTEN_FREE'],
      },
    ],
  },
];

const ASPECT_RATIO_CSS: Record<MenuAppearanceDTO['image_ratio'], string> = {
  '1:1': '1 / 1',
  '4:3': '4 / 3',
  '16:9': '16 / 9',
};

export function LivePreviewPanel({
  restaurantName,
  description,
  primaryColor = '#174A3A',
  secondaryColor = '#EA580C',
  backgroundColor = '#FFFFFF',
  textColor = '#171717',
  fontFamily = 'Inter',
  borderRadius = 'medium',
  logoUrl,
  coverImageUrl,
  appearance,
  categories,
}: LivePreviewPanelProps) {
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [theme, setTheme] = useState<PreviewTheme>('light');
  const [activeCategoryIdx, setActiveCategoryIdx] = useState(0);

  const previewCategories =
    categories && categories.length > 0 ? categories : DEFAULT_PREVIEW_CATEGORIES;
  const resolvedLogoUrl = resolveMediaUrl(logoUrl);
  const resolvedCoverUrl = resolveMediaUrl(coverImageUrl);
  const radiusCss = appearance.card_style === 'flat' ? '0px' : resolveBorderRadiusCss(borderRadius);

  const resolvedBg = theme === 'dark' ? '#171717' : backgroundColor;
  const resolvedFg = theme === 'dark' ? '#F5F5F5' : textColor;

  const scopedVars = {
    '--preview-primary': primaryColor,
    '--preview-secondary': secondaryColor,
    '--preview-bg': resolvedBg,
    '--preview-fg': resolvedFg,
    fontFamily,
    backgroundColor: 'var(--preview-bg)',
    color: 'var(--preview-fg)',
    width: DEVICE_WIDTHS[device],
    maxWidth: '100%',
    marginInline: 'auto',
    border: '1px solid var(--border)',
    borderRadius: radiusCss,
    padding: '16px',
    transition: 'width 180ms ease',
  } as CSSProperties;

  const isListLayout = appearance.layout === 'list' || appearance.layout === 'compact';
  const columnCount = isListLayout
    ? 1
    : device === 'mobile'
      ? appearance.columns_mobile
      : device === 'tablet'
        ? appearance.columns_tablet
        : appearance.columns_desktop;

  const visibleCategories =
    appearance.category_navigation === 'tabs' || appearance.layout === 'category_tabs'
      ? [previewCategories[Math.min(activeCategoryIdx, previewCategories.length - 1)]]
      : previewCategories;

  return (
    <Card>
      <CardHeader>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <CardTitle>Live Draft Preview</CardTitle>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['desktop', 'tablet', 'mobile'] as PreviewDevice[]).map((d) => (
              <Button
                key={d}
                type="button"
                size="sm"
                variant={device === d ? 'primary' : 'outline'}
                onClick={() => setDevice(d)}
              >
                {d}
              </Button>
            ))}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            >
              Theme: {theme}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div
          data-testid="preview-canvas"
          data-device={device}
          data-theme={theme}
          style={scopedVars}
        >
          {resolvedCoverUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={resolvedCoverUrl}
              alt={`${restaurantName} cover`}
              style={{
                width: '100%',
                height: device === 'mobile' ? '96px' : '136px',
                objectFit: 'cover',
                borderRadius: radiusCss,
                marginBottom: '12px',
              }}
            />
          )}

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {resolvedLogoUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={resolvedLogoUrl}
                  alt={`${restaurantName} logo`}
                  style={{
                    width: '40px',
                    height: '40px',
                    objectFit: 'cover',
                    borderRadius: radiusCss,
                    border: `1px solid ${primaryColor}`,
                  }}
                />
              )}
              <h3 style={{ margin: 0 }}>{restaurantName}</h3>
            </div>
            <Badge variant="primary">{appearance.layout}</Badge>
          </div>

          {description && <p style={{ opacity: 0.8, marginTop: '6px' }}>{description}</p>}

          {appearance.category_navigation !== 'none' && previewCategories.length > 0 && (
            <div
              style={{
                display: 'flex',
                gap: '6px',
                flexWrap: 'wrap',
                marginTop: '10px',
              }}
            >
              {previewCategories.map((cat, idx) => (
                <button
                  key={cat.id ?? cat.name}
                  type="button"
                  onClick={() => setActiveCategoryIdx(idx)}
                  style={{
                    padding: '4px 10px',
                    borderRadius: '999px',
                    border: `1px solid ${idx === activeCategoryIdx ? primaryColor : 'var(--border)'}`,
                    backgroundColor: idx === activeCategoryIdx ? primaryColor : 'transparent',
                    color: idx === activeCategoryIdx ? '#ffffff' : 'inherit',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}

          {visibleCategories.map((cat) => (
            <div key={cat.id ?? cat.name} style={{ marginTop: '16px' }}>
              <h4
                style={{
                  margin: '0 0 8px',
                  fontSize: '0.95rem',
                  color: primaryColor,
                }}
              >
                {cat.name}
              </h4>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                  gap: '12px',
                }}
              >
                {cat.items.map((item) => {
                  const itemImageUrl = resolveMediaUrl(item.image_url);
                  return (
                    <div
                      key={item.id ?? item.name}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: radiusCss,
                        boxShadow:
                          appearance.card_style === 'elevated'
                            ? '0 4px 12px rgba(0, 0, 0, 0.08)'
                            : 'none',
                        padding: appearance.layout === 'compact' ? '8px 10px' : '12px',
                        display: 'grid',
                        gap: '6px',
                      }}
                    >
                      {appearance.show_item_images && itemImageUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={itemImageUrl}
                          alt={item.name}
                          style={{
                            width: '100%',
                            aspectRatio: ASPECT_RATIO_CSS[appearance.image_ratio],
                            objectFit: 'cover',
                            borderRadius: radiusCss,
                          }}
                        />
                      )}
                      <strong>{item.name}</strong>
                      {appearance.show_item_descriptions && item.description && (
                        <p style={{ margin: 0, fontSize: '12px', opacity: 0.78 }}>
                          {item.description}
                        </p>
                      )}
                      {appearance.show_dietary_labels &&
                        item.dietary &&
                        item.dietary.length > 0 && (
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {item.dietary.map((label) => (
                              <span
                                key={label}
                                style={{
                                  fontSize: '10px',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: `1px solid ${secondaryColor}`,
                                  color: secondaryColor,
                                }}
                              >
                                {label}
                              </span>
                            ))}
                          </div>
                        )}
                      {appearance.show_prices && (
                        <p
                          style={{
                            margin: 0,
                            fontWeight: 600,
                            textAlign: appearance.price_alignment,
                            color: primaryColor,
                          }}
                        >
                          {item.price}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
