'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Input, Stack } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function RestaurantProfileSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [cuisineType, setCuisineType] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [description, setDescription] = useState('');
  const [priceRange, setPriceRange] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [publicEmail, setPublicEmail] = useState('');
  const [publicPhone, setPublicPhone] = useState('');
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  useEffect(() => {
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) return;
    if (orgCtx && !orgCtx.activeOrganization) return;

    let cancelled = false;
    setError(null);
    setStatus(null);
    setLoaded(false);
    setVersion(undefined);
    setDisplayName('');
    setCuisineType('');
    setShortDescription('');
    setDescription('');
    setPriceRange('');
    setWebsiteUrl('');
    setPublicEmail('');
    setPublicPhone('');
    restaurantConfigApi
      .getProfile(params.restaurantId, reqCtx)
      .then((res) => {
        if (cancelled) return;
        const d = res.data;
        if (!d) return;
        setDisplayName(d.display_name);
        setCuisineType(d.cuisine_type ?? '');
        setShortDescription(d.short_description ?? '');
        setDescription(d.description ?? '');
        setPriceRange(d.price_range ?? '');
        setWebsiteUrl(d.website_url ?? '');
        setPublicEmail(d.public_email ?? '');
        setPublicPhone(d.public_phone ?? '');
        setVersion(d.version);
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load restaurant profile.');
      });
    return () => {
      cancelled = true;
    };
  }, [params.restaurantId, auth?.status, auth?.accessToken, orgCtx?.activeOrganization?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || isPending || !loaded) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const updated = await restaurantConfigApi.updateProfile(
        params.restaurantId,
        {
          display_name: displayName,
          cuisine_type: cuisineType || null,
          short_description: shortDescription || null,
          description: description || null,
          price_range: priceRange || null,
          website_url: websiteUrl || null,
          public_email: publicEmail || null,
          public_phone: publicPhone || null,
          expected_version: version,
        },
        reqCtx,
      );
      if (updated.data) setVersion(updated.data.version);
      setStatus('Profile saved.');
      notify({ title: 'Restaurant profile saved', variant: 'success' });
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
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`/dashboard/restaurants/${params.restaurantId}/settings/profile`)}`}
            >
              sign in
            </Link>{' '}
            to edit restaurant profile settings.
          </Alert>
        )}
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
                  label="Price Range"
                  placeholder="$$"
                  value={priceRange}
                  onChange={(e) => setPriceRange(e.target.value)}
                />
                <Input
                  label="Short Description"
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                />
                <Input
                  label="Full Description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
                <Input
                  label="Website URL"
                  type="url"
                  placeholder="https://myrestaurant.com"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                />
                <Input
                  label="Public Email"
                  type="email"
                  value={publicEmail}
                  onChange={(e) => setPublicEmail(e.target.value)}
                />
                <Input
                  label="Public Phone"
                  type="tel"
                  placeholder="+91 98765 43210"
                  value={publicPhone}
                  onChange={(e) => setPublicPhone(e.target.value)}
                />
                <div>
                  <Button type="submit" loading={saving} disabled={isPending || !loaded}>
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
