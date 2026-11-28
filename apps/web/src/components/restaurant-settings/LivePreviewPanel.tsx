'use client';

import { useState, type CSSProperties } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@menu-it/ui';
import type { MenuAppearanceDTO } from '@/services/restaurant-config-api';

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type PreviewTheme = 'light' | 'dark';

export interface LivePreviewPanelProps {
  restaurantName: string;
  description?: string | null;
  primaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: string;
  appearance: MenuAppearanceDTO;
}

const DEVICE_WIDTHS: Record<PreviewDevice, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '375px',
};

export function LivePreviewPanel({
  restaurantName,
  description,
  primaryColor = '#174A3A',
  backgroundColor = '#FFFFFF',
  textColor = '#171717',
  fontFamily = 'Inter',
  appearance,
}: LivePreviewPanelProps) {
  const [device, setDevice] = useState<PreviewDevice>('desktop');
  const [theme, setTheme] = useState<PreviewTheme>('light');

  const resolvedBg = theme === 'dark' ? '#171717' : backgroundColor;
  const resolvedFg = theme === 'dark' ? '#F5F5F5' : textColor;

  const scopedVars = {
    '--preview-primary': primaryColor,
    '--preview-bg': resolvedBg,
    '--preview-fg': resolvedFg,
    fontFamily,
    backgroundColor: 'var(--preview-bg)',
    color: 'var(--preview-fg)',
    width: DEVICE_WIDTHS[device],
    maxWidth: '100%',
    marginInline: 'auto',
    border: '1px solid var(--border)',
    borderRadius: 'var(--radius-lg)',
    padding: '20px',
  } as CSSProperties;

  return (
    <Card>
      <CardHeader>
        <div
          style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
        >
          <CardTitle>Live Draft Preview</CardTitle>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['desktop', 'tablet', 'mobile'] as PreviewDevice[]).map((d) => (
              <Button
                key={d}
                size="sm"
                variant={device === d ? 'primary' : 'outline'}
                onClick={() => setDevice(d)}
              >
                {d}
              </Button>
            ))}
            <Button
              size="sm"
              variant="secondary"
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>{restaurantName}</h3>
            <Badge variant="primary">{appearance.layout}</Badge>
          </div>
          {description && <p style={{ opacity: 0.8, marginTop: '6px' }}>{description}</p>}
          <div
            style={{
              marginTop: '16px',
              display: 'grid',
              gridTemplateColumns:
                device === 'mobile'
                  ? `repeat(${appearance.columns_mobile}, 1fr)`
                  : device === 'tablet'
                    ? `repeat(${appearance.columns_tablet}, 1fr)`
                    : `repeat(${appearance.columns_desktop}, 1fr)`,
              gap: '12px',
            }}
          >
            {['Signature Bowl', 'Artisan Flatbread', 'Seasonal Salad'].map((item) => (
              <div
                key={item}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: appearance.card_style === 'flat' ? '0px' : '8px',
                  padding: '12px',
                }}
              >
                <strong>{item}</strong>
                {appearance.show_item_descriptions && (
                  <p style={{ margin: '4px 0', fontSize: '12px', opacity: 0.75 }}>
                    Freshly prepared with house ingredients.
                  </p>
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
                    ₹320
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
