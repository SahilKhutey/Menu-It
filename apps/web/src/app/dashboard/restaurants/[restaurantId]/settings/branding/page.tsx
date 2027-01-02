'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BORDER_RADIUS_OPTIONS,
  RESTAURANT_THEME_PRESETS,
  SUPPORTED_RESTAURANT_FONTS,
  getContrastRatio,
  meetsContrastAA,
  type RestaurantThemePresetSummary,
} from '@menu-it/theme-engine';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Grid,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ImageUploader } from '@/components/media/ImageUploader';
import {
  LivePreviewPanel,
  type PreviewMenuCategory,
} from '@/components/restaurant-settings/LivePreviewPanel';
import {
  DEFAULT_MENU_APPEARANCE,
  loadRestaurantPreviewCategories,
} from '@/components/restaurant-settings/preview-helpers';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { restaurantConfigApi, type MenuAppearanceDTO } from '@/services/restaurant-config-api';

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

function ColorField({ label, value, onChange }: ColorFieldProps) {
  const safePickerValue = /^#[0-9A-Fa-f]{6}$/.test(value) ? value : '#171717';
  return (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
      <div style={{ flex: 1 }}>
        <Input label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      </div>
      <input
        type="color"
        aria-label={`${label} picker`}
        value={safePickerValue}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        style={{
          width: '40px',
          height: '38px',
          border: '1px solid var(--border-color, #d4d4d8)',
          borderRadius: '6px',
          padding: '2px',
          cursor: 'pointer',
        }}
      />
    </div>
  );
}

export default function RestaurantBrandingSettingsPage() {
  const params = useParams<{ restaurantId: string }>();
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();

  const [restaurantName, setRestaurantName] = useState('Menu Preview');
  const [logoAssetId, setLogoAssetId] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [coverAssetId, setCoverAssetId] = useState<string | null>(null);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);

  const [themePreset, setThemePreset] = useState<string>('contemporary');
  const [primaryColor, setPrimaryColor] = useState('#174A3A');
  const [secondaryColor, setSecondaryColor] = useState('#EA580C');
  const [accentColor, setAccentColor] = useState('#ECFDF5');
  const [backgroundColor, setBackgroundColor] = useState('#FFFFFF');
  const [textColor, setTextColor] = useState('#171717');
  const [fontFamily, setFontFamily] = useState('Inter');
  const [borderRadius, setBorderRadius] = useState('medium');
  const [revision, setRevision] = useState<number | undefined>(undefined);

  const [appearance, setAppearance] = useState<MenuAppearanceDTO>(DEFAULT_MENU_APPEARANCE);
  const [previewCategories, setPreviewCategories] = useState<PreviewMenuCategory[]>([]);

  const [saving, setSaving] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const hasAuthProvider = Boolean(auth);
  const activeOrgId = orgCtx?.activeOrganization?.id;
  const hasOrgProvider = Boolean(orgCtx);

  const hydrateBranding = useCallback(async () => {
    if (!params.restaurantId) return;
    if (hasAuthProvider && authStatus === 'loading') return;
    if (hasAuthProvider && !authToken) return;
    if (hasOrgProvider && !activeOrgId) return;

    const ctx = { token: authToken ?? undefined, organizationId: activeOrgId };
    setError(null);
    try {
      let appearanceWarning = false;
      const [brandingRes, appearanceRes, profileRes] = await Promise.all([
        restaurantConfigApi.getBranding(params.restaurantId, ctx),
        restaurantConfigApi.getMenuAppearance(params.restaurantId, ctx).catch(() => {
          appearanceWarning = true;
          return null;
        }),
        restaurantConfigApi.getProfile(params.restaurantId, ctx).catch(() => null),
      ]);
      const d = brandingRes.data;
      if (d) {
        if (d.logo_asset_id !== undefined) setLogoAssetId(d.logo_asset_id ?? null);
        if (d.logo_url !== undefined) setLogoUrl(d.logo_url ?? null);
        if (d.cover_asset_id !== undefined) setCoverAssetId(d.cover_asset_id ?? null);
        if (d.cover_image_url !== undefined) setCoverImageUrl(d.cover_image_url ?? null);
        if (d.theme_preset) setThemePreset(d.theme_preset);
        if (d.primary_color) setPrimaryColor(d.primary_color);
        if (d.secondary_color) setSecondaryColor(d.secondary_color);
        if (d.accent_color) setAccentColor(d.accent_color);
        if (d.background_color) setBackgroundColor(d.background_color);
        if (d.text_color) setTextColor(d.text_color);
        if (d.font_family) setFontFamily(d.font_family);
        if (d.border_radius) setBorderRadius(d.border_radius);
        setRevision(d.revision);
      }
      if (appearanceRes?.data) setAppearance(appearanceRes.data);
      if (appearanceWarning) {
        setError(
          'Preview layout loaded with defaults because menu appearance could not be fetched.',
        );
      }
      if (profileRes?.data?.display_name) setRestaurantName(profileRes.data.display_name);

      if (authToken && activeOrgId) {
        const cats = await loadRestaurantPreviewCategories(
          authToken,
          activeOrgId,
          params.restaurantId,
        );
        setPreviewCategories(cats);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load branding settings.');
    }
  }, [params.restaurantId, hasAuthProvider, authStatus, authToken, hasOrgProvider, activeOrgId]);

  useEffect(() => {
    void hydrateBranding();
  }, [hydrateBranding]);

  const applyPreset = (preset: RestaurantThemePresetSummary) => {
    setThemePreset(preset.id);
    setPrimaryColor(preset.primaryColor);
    setSecondaryColor(preset.secondaryColor);
    setAccentColor(preset.accentColor);
    setBackgroundColor(preset.backgroundColor);
    setTextColor(preset.textColor);
    setFontFamily(preset.fontFamily);
    setBorderRadius(preset.borderRadius);
    setStatus(`Applied "${preset.name}" preset — save draft to persist.`);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || isPending) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const updated = await restaurantConfigApi.updateBranding(
        params.restaurantId,
        {
          logo_asset_id: logoAssetId,
          cover_asset_id: coverAssetId,
          theme_preset: themePreset,
          primary_color: primaryColor,
          secondary_color: secondaryColor,
          accent_color: accentColor,
          background_color: backgroundColor,
          text_color: textColor,
          font_family: fontFamily,
          border_radius: borderRadius,
          expected_revision: revision,
        },
        reqCtx,
      );
      if (updated.data) setRevision(updated.data.revision);
      setStatus('Branding updated in draft.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update branding.');
    } finally {
      setSaving(false);
    }
  };

  const handleValidateServer = async () => {
    setError(null);
    setStatus(null);
    try {
      const res = await restaurantConfigApi.validateBranding(params.restaurantId, reqCtx);
      if (res.data) {
        setStatus(
          `Saved theme validation: ${res.data.valid ? 'WCAG AA compliant' : 'Low contrast warning'} (ratio ${res.data.contrast.ratio.toFixed(2)}:1).`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to validate branding.');
    }
  };

  const handleConfirmReset = async () => {
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.resetBranding(params.restaurantId, reqCtx);
      setConfirmResetOpen(false);
      await hydrateBranding();
      setStatus('Branding reset to platform defaults.');
    } catch (err) {
      setConfirmResetOpen(false);
      setError(err instanceof Error ? err.message : 'Unable to reset branding.');
    }
  };

  const contrastRatio =
    /^#[0-9A-Fa-f]{6}$/.test(textColor) && /^#[0-9A-Fa-f]{6}$/.test(backgroundColor)
      ? getContrastRatio(textColor, backgroundColor)
      : null;
  const contrastPasses =
    contrastRatio !== null && meetsContrastAA(textColor, backgroundColor, false);

  return (
    <PageContainer
      title="Branding & Visual Theme Studio"
      description="Select a curated theme preset, customize colors and fonts, upload brand visuals, and preview before publishing."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Branding & Theme' },
      ]}
    >
      <Stack gap="lg">
        {auth && auth.status === 'unauthenticated' && !auth.accessToken && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=/dashboard/restaurants/${params.restaurantId}/settings/branding`}
            >
              sign in
            </Link>{' '}
            to customize restaurant branding.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Curated Theme Presets</CardTitle>
          </CardHeader>
          <CardContent>
            <Grid minColumnWidth="14rem" gap="sm">
              {RESTAURANT_THEME_PRESETS.map((preset) => {
                const selected = themePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    aria-pressed={selected}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      border: selected
                        ? `2px solid ${preset.primaryColor}`
                        : '1px solid var(--border-color, #e5e7eb)',
                      backgroundColor: preset.backgroundColor,
                      color: preset.textColor,
                      display: 'grid',
                      gap: '6px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <strong>{preset.name}</strong>
                      <span style={{ display: 'flex', gap: '4px' }}>
                        {[preset.primaryColor, preset.secondaryColor].map((hex) => (
                          <span
                            key={hex}
                            style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '999px',
                              backgroundColor: hex,
                              border: '1px solid rgba(0,0,0,0.15)',
                            }}
                          />
                        ))}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>{preset.description}</span>
                  </button>
                );
              })}
            </Grid>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <CardTitle>Colors, Typography &amp; Media Assets</CardTitle>
              {contrastRatio !== null && (
                <Badge variant={contrastPasses ? 'success' : 'warning'}>
                  Contrast {contrastRatio.toFixed(2)}:1{' '}
                  {contrastPasses ? '(AA Pass)' : '(Low Contrast)'}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Grid minColumnWidth="18rem" gap="md">
                  <ImageUploader
                    label="Restaurant Logo"
                    token={auth?.accessToken ?? ''}
                    organizationId={orgCtx?.activeOrganization?.id ?? ''}
                    currentImageUrl={logoUrl}
                    previewAlt="Restaurant logo preview"
                    onUploaded={async (uploaded) => {
                      setLogoAssetId(uploaded.id);
                      setLogoUrl(uploaded.content_url);
                      const updated = await restaurantConfigApi.updateBranding(
                        params.restaurantId,
                        { logo_asset_id: uploaded.id, expected_revision: revision },
                        reqCtx,
                      );
                      if (updated.data) setRevision(updated.data.revision);
                      setStatus('Restaurant logo uploaded.');
                    }}
                  />
                  <ImageUploader
                    label="Storefront Cover Image"
                    token={auth?.accessToken ?? ''}
                    organizationId={orgCtx?.activeOrganization?.id ?? ''}
                    currentImageUrl={coverImageUrl}
                    previewAlt="Storefront cover preview"
                    onUploaded={async (uploaded) => {
                      setCoverAssetId(uploaded.id);
                      setCoverImageUrl(uploaded.content_url);
                      const updated = await restaurantConfigApi.updateBranding(
                        params.restaurantId,
                        { cover_asset_id: uploaded.id, expected_revision: revision },
                        reqCtx,
                      );
                      if (updated.data) setRevision(updated.data.revision);
                      setStatus('Cover image uploaded.');
                    }}
                  />
                </Grid>

                <Grid minColumnWidth="15rem" gap="md">
                  <ColorField
                    label="Primary Hex Color"
                    value={primaryColor}
                    onChange={setPrimaryColor}
                  />
                  <ColorField
                    label="Secondary Hex Color"
                    value={secondaryColor}
                    onChange={setSecondaryColor}
                  />
                  <ColorField
                    label="Accent Hex Color"
                    value={accentColor}
                    onChange={setAccentColor}
                  />
                  <ColorField
                    label="Background Hex Color"
                    value={backgroundColor}
                    onChange={setBackgroundColor}
                  />
                  <ColorField label="Text Hex Color" value={textColor} onChange={setTextColor} />
                  <Select
                    label="Font Family"
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    options={SUPPORTED_RESTAURANT_FONTS.map((f) => ({ value: f, label: f }))}
                  />
                  <Select
                    label="Corner Style"
                    value={borderRadius}
                    onChange={(e) => setBorderRadius(e.target.value)}
                    options={BORDER_RADIUS_OPTIONS.map((opt) => ({
                      value: opt.value,
                      label: opt.label,
                    }))}
                  />
                </Grid>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <Button type="submit" loading={saving} disabled={isPending}>
                    Save Branding
                  </Button>
                  <Button type="button" variant="outline" onClick={handleValidateServer}>
                    Validate Contrast
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setConfirmResetOpen(true)}>
                    Reset to Defaults
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>

        <LivePreviewPanel
          restaurantName={restaurantName}
          primaryColor={primaryColor}
          secondaryColor={secondaryColor}
          backgroundColor={backgroundColor}
          textColor={textColor}
          fontFamily={fontFamily}
          borderRadius={borderRadius}
          logoUrl={logoUrl}
          coverImageUrl={coverImageUrl}
          appearance={appearance}
          categories={previewCategories}
        />
      </Stack>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Branding Theme"
        description="Restore primary, secondary, accent, background, text colors, and typography back to platform defaults?"
        confirmLabel="Reset branding"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </PageContainer>
  );
}
