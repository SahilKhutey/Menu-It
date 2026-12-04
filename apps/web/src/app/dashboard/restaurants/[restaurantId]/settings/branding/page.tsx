'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Input, Stack } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function RestaurantBrandingSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const [primaryColor, setPrimaryColor] = useState('#111827');
  const [secondaryColor, setSecondaryColor] = useState('#F97316');
  const [fontFamily, setFontFamily] = useState('Inter');
  const [revision, setRevision] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    restaurantConfigApi
      .getBranding(params.restaurantId)
      .then((res) => {
        const d = res.data;
        if (!d) return;
        if (d.primary_color) setPrimaryColor(d.primary_color);
        if (d.secondary_color) setSecondaryColor(d.secondary_color);
        if (d.font_family) setFontFamily(d.font_family);
        setRevision(d.revision);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load branding settings.'),
      );
  }, [params.restaurantId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const updated = await restaurantConfigApi.updateBranding(params.restaurantId, {
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        font_family: fontFamily,
        expected_revision: revision,
      });
      if (updated.data) setRevision(updated.data.revision);
      setStatus('Branding updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update branding.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Branding & Theme"
      description="Configure brand colors, typography, and digital menu theme preview."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Branding & Theme' },
      ]}
    >
      <Stack gap="md">
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Brand Tokens</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Input
                  label="Primary Hex Color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
                <Input
                  label="Secondary Hex Color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                />
                <Input
                  label="Font Family"
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                />
                <div
                  style={{
                    padding: '16px',
                    borderRadius: '8px',
                    border: `1px solid ${primaryColor}`,
                    fontFamily,
                  }}
                >
                  <p style={{ margin: '0 0 4px', fontWeight: 600, color: primaryColor }}>
                    Brand Preview Header
                  </p>
                  <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: secondaryColor }}>
                    Accent &amp; Secondary Color Sample
                  </p>
                </div>
                <div>
                  <Button type="submit" loading={saving}>
                    Save Branding
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
