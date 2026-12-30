'use client';

import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Grid,
  Select,
  Stack,
} from '@menu-it/ui';
import {
  LivePreviewPanel,
  type PreviewMenuCategory,
} from '@/components/restaurant-settings/LivePreviewPanel';
import {
  DEFAULT_MENU_APPEARANCE,
  loadStudioPreviewData,
} from '@/components/restaurant-settings/preview-helpers';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi, type MenuAppearanceDTO } from '@/services/restaurant-config-api';

export default function MenuAppearanceSettingsPage() {
  const params = useParams<{ restaurantId: string }>();
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const [config, setConfig] = useState<MenuAppearanceDTO>(DEFAULT_MENU_APPEARANCE);
  const [restaurantName, setRestaurantName] = useState('Menu Preview');
  const [description, setDescription] = useState<string | null>(
    'Live preview of your selected layout and card presentation.',
  );
  const [brandColors, setBrandColors] = useState<{
    primaryColor?: string;
    secondaryColor?: string;
    backgroundColor?: string;
    textColor?: string;
    fontFamily?: string;
    borderRadius?: string | null;
    logoUrl?: string | null;
    coverImageUrl?: string | null;
  }>({});
  const [previewCategories, setPreviewCategories] = useState<PreviewMenuCategory[]>([]);
  const [saving, setSaving] = useState(false);
  const [snapshotStatus, setSnapshotStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const hasAuthProvider = Boolean(auth);
  const activeOrgId = orgCtx?.activeOrganization?.id;
  const hasOrgProvider = Boolean(orgCtx);

  useEffect(() => {
    if (!params.restaurantId) return;
    if (hasAuthProvider && authStatus === 'loading') return;
    if (hasAuthProvider && !authToken) return;
    if (hasOrgProvider && !activeOrgId) return;

    const ctx = { token: authToken ?? undefined, organizationId: activeOrgId };
    setError(null);
    let appearanceFailed = false;
    Promise.all([
      restaurantConfigApi.getMenuAppearance(params.restaurantId, ctx).catch(() => {
        appearanceFailed = true;
        return null;
      }),
      loadStudioPreviewData(params.restaurantId, authToken ?? undefined, activeOrgId),
    ])
      .then(([appRes, studio]) => {
        if (appRes?.data) setConfig(appRes.data);
        if (appearanceFailed) {
          setError(
            'Unable to load saved menu appearance settings. Refresh before saving to avoid overwriting them.',
          );
        }
        setRestaurantName(studio.restaurantName);
        if (studio.description) setDescription(studio.description);
        if (studio.branding) {
          setBrandColors({
            primaryColor: studio.branding.primary_color ?? undefined,
            secondaryColor: studio.branding.secondary_color ?? undefined,
            backgroundColor: studio.branding.background_color ?? undefined,
            textColor: studio.branding.text_color ?? undefined,
            fontFamily: studio.branding.font_family ?? undefined,
            borderRadius: studio.branding.border_radius ?? undefined,
            logoUrl: studio.branding.logo_url ?? null,
            coverImageUrl: studio.branding.cover_image_url ?? null,
          });
        }
        setPreviewCategories(studio.categories);
      })
      .catch(() => {
        // Keep safe defaults
      });
  }, [params.restaurantId, hasAuthProvider, authStatus, authToken, hasOrgProvider, activeOrgId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await restaurantConfigApi.updateMenuAppearance(params.restaurantId, config, reqCtx);
      notify({ title: 'Menu appearance saved to draft', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save menu appearance.');
    } finally {
      setSaving(false);
    }
  };

  const handleDraftPreviewSnapshot = async () => {
    setError(null);
    setSnapshotStatus(null);
    try {
      const res = await restaurantConfigApi.createPreview(params.restaurantId, reqCtx);
      if (res.data) {
        setSnapshotStatus(
          `Draft preview generated (${res.data.preview_id.slice(0, 8)}, layout: ${res.data.draft.menu_appearance.layout}).`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate server draft preview.');
    }
  };

  return (
    <PageContainer
      title="Menu Appearance"
      description="Customize digital menu layout templates, responsive grid columns, cards, and item presentation."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Menu Appearance' },
      ]}
    >
      <Stack gap="lg">
        {auth && auth.status === 'unauthenticated' && !auth.accessToken && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=/dashboard/restaurants/${params.restaurantId}/settings/menu-appearance`}
            >
              sign in
            </Link>{' '}
            to customize menu appearance.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {snapshotStatus && <Alert variant="info">{snapshotStatus}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Presentation Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Grid minColumnWidth="14rem" gap="md">
                  <Select
                    label="Layout template"
                    value={config.layout}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        layout: e.target.value as MenuAppearanceDTO['layout'],
                      }))
                    }
                    options={[
                      { value: 'grid', label: 'Grid' },
                      { value: 'list', label: 'List' },
                      { value: 'editorial', label: 'Editorial' },
                      { value: 'category_tabs', label: 'Category Tabs' },
                      { value: 'compact', label: 'Compact' },
                      { value: 'featured', label: 'Featured' },
                    ]}
                  />
                  <Select
                    label="Category navigation"
                    value={config.category_navigation}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        category_navigation: e.target
                          .value as MenuAppearanceDTO['category_navigation'],
                      }))
                    }
                    options={[
                      { value: 'sticky', label: 'Sticky Pills' },
                      { value: 'tabs', label: 'Category Tabs' },
                      { value: 'none', label: 'None' },
                    ]}
                  />
                  <Select
                    label="Card style"
                    value={config.card_style}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        card_style: e.target.value as MenuAppearanceDTO['card_style'],
                      }))
                    }
                    options={[
                      { value: 'rounded', label: 'Rounded' },
                      { value: 'elevated', label: 'Elevated' },
                      { value: 'flat', label: 'Flat' },
                    ]}
                  />
                  <Select
                    label="Image ratio"
                    value={config.image_ratio}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        image_ratio: e.target.value as MenuAppearanceDTO['image_ratio'],
                      }))
                    }
                    options={[
                      { value: '4:3', label: '4:3 Classic' },
                      { value: '1:1', label: '1:1 Square' },
                      { value: '16:9', label: '16:9 Wide' },
                    ]}
                  />
                  <Select
                    label="Price alignment"
                    value={config.price_alignment}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        price_alignment: e.target.value as MenuAppearanceDTO['price_alignment'],
                      }))
                    }
                    options={[
                      { value: 'right', label: 'Right' },
                      { value: 'left', label: 'Left' },
                    ]}
                  />
                  <Select
                    label="Desktop columns"
                    value={String(config.columns_desktop)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        columns_desktop: Number(e.target.value) as 1 | 2 | 3 | 4,
                      }))
                    }
                    options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: `${n} columns` }))}
                  />
                  <Select
                    label="Tablet columns"
                    value={String(config.columns_tablet)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        columns_tablet: Number(e.target.value) as 1 | 2 | 3,
                      }))
                    }
                    options={[1, 2, 3].map((n) => ({ value: String(n), label: `${n} columns` }))}
                  />
                  <Select
                    label="Mobile columns"
                    value={String(config.columns_mobile)}
                    onChange={(e) =>
                      setConfig((prev) => ({
                        ...prev,
                        columns_mobile: Number(e.target.value) as 1 | 2,
                      }))
                    }
                    options={[1, 2].map((n) => ({
                      value: String(n),
                      label: `${n} column${n > 1 ? 's' : ''}`,
                    }))}
                  />
                </Grid>

                <Grid minColumnWidth="14rem" gap="sm">
                  <Checkbox
                    label="Show item images"
                    checked={config.show_item_images}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, show_item_images: e.target.checked }))
                    }
                  />
                  <Checkbox
                    label="Show item descriptions"
                    checked={config.show_item_descriptions}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, show_item_descriptions: e.target.checked }))
                    }
                  />
                  <Checkbox
                    label="Show prices"
                    checked={config.show_prices}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, show_prices: e.target.checked }))
                    }
                  />
                  <Checkbox
                    label="Show dietary labels"
                    checked={config.show_dietary_labels}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, show_dietary_labels: e.target.checked }))
                    }
                  />
                  <Checkbox
                    label="Show category header images"
                    checked={config.show_category_images}
                    onChange={(e) =>
                      setConfig((prev) => ({ ...prev, show_category_images: e.target.checked }))
                    }
                  />
                </Grid>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <Button type="submit" loading={saving} disabled={isPending}>
                    Save appearance draft
                  </Button>
                  <Button type="button" variant="outline" onClick={handleDraftPreviewSnapshot}>
                    Verify Server Preview
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>

        <LivePreviewPanel
          restaurantName={restaurantName}
          description={description}
          primaryColor={brandColors.primaryColor}
          secondaryColor={brandColors.secondaryColor}
          backgroundColor={brandColors.backgroundColor}
          textColor={brandColors.textColor}
          fontFamily={brandColors.fontFamily}
          borderRadius={brandColors.borderRadius}
          logoUrl={brandColors.logoUrl}
          coverImageUrl={brandColors.coverImageUrl}
          appearance={config}
          categories={previewCategories}
        />
      </Stack>
    </PageContainer>
  );
}
