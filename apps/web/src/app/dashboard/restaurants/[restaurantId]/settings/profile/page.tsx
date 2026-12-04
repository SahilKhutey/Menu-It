'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Input, Stack } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function RestaurantProfileSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const [displayName, setDisplayName] = useState('');
  const [cuisineType, setCuisineType] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [publicEmail, setPublicEmail] = useState('');
  const [publicPhone, setPublicPhone] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    restaurantConfigApi
      .getProfile(params.restaurantId)
      .then((res) => {
        const d = res.data;
        if (!d) return;
        setDisplayName(d.display_name);
        setCuisineType(d.cuisine_type ?? '');
        setShortDescription(d.short_description ?? '');
        setPublicEmail(d.public_email ?? '');
        setPublicPhone(d.public_phone ?? '');
        setVersion(d.version);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load restaurant profile.'),
      );
  }, [params.restaurantId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const updated = await restaurantConfigApi.updateProfile(params.restaurantId, {
        display_name: displayName,
        cuisine_type: cuisineType || null,
        short_description: shortDescription || null,
        public_email: publicEmail || null,
        public_phone: publicPhone || null,
        expected_version: version,
      });
      if (updated.data) setVersion(updated.data.version);
      setStatus('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Restaurant Profile"
      description="Manage customer-facing restaurant identity, cuisine, and contact details."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Profile & Identity' },
      ]}
    >
      <Stack gap="md">
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Public Identity Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Input
                  label="Display Name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
                <Input
                  label="Cuisine Type"
                  value={cuisineType}
                  onChange={(e) => setCuisineType(e.target.value)}
                />
                <Input
                  label="Short Description"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                />
                <Input
                  label="Public Email"
                  type="email"
                  value={publicEmail}
                  onChange={(e) => setPublicEmail(e.target.value)}
                />
                <Input
                  label="Public Phone"
                  value={publicPhone}
                  onChange={(e) => setPublicPhone(e.target.value)}
                />
                <div>
                  <Button type="submit" loading={saving}>
                    Save Profile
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
