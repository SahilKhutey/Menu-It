'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Select,
  Stack,
} from '@menu-it/ui';
import { LivePreviewPanel } from '@/components/restaurant-settings/LivePreviewPanel';
import { PageContainer } from '@/components/shell';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi, type MenuAppearanceDTO } from '@/services/restaurant-config-api';

const DEFAULT_APPEARANCE: MenuAppearanceDTO = {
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

export default function MenuAppearanceSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const { notify } = useToast();
  const [config, setConfig] = useState<MenuAppearanceDTO>(DEFAULT_APPEARANCE);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    restaurantConfigApi
      .getMenuAppearance(params.restaurantId)
      .then((res) => {
        if (res.data) setConfig(res.data);
      })
      .catch(() => {
        // Keep defaults if draft not yet initialized
      });
  }, [params.restaurantId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await restaurantConfigApi.updateMenuAppearance(params.restaurantId, config);
      notify({ title: 'Menu appearance saved to draft', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save menu appearance.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Menu Appearance"
      description="Customize digital menu layout templates, cards, and item presentation."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Menu Appearance' },
      ]}
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Presentation Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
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
                <div>
                  <Button type="submit" loading={saving}>
                    Save appearance draft
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>

        <LivePreviewPanel
          restaurantName="Menu Preview"
          description="Live preview of your selected layout and card presentation."
          appearance={config}
        />
      </Stack>
    </PageContainer>
  );
}
