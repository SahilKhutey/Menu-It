'use client';

import { Suspense, useState, type FormEvent } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  Input,
} from '@menu-it/ui';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { createOrgRestaurant } from '@/services/org-api';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function NewRestaurantForm() {
  const params = useParams<{ organizationId: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isOnboarding = searchParams.get('onboarding') === '1';
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await createOrgRestaurant(
        params.organizationId,
        {
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          timezone: timezone.trim(),
        },
        auth?.accessToken ?? undefined,
      );
      await orgCtx?.refreshContext(params.organizationId);
      if (res.data?.id) {
        orgCtx?.setSelectedRestaurantId(res.data.id);
      }
      router.push(
        isOnboarding
          ? '/dashboard'
          : `/dashboard/organizations/${params.organizationId}/restaurants`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create restaurant.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container size="sm" style={{ padding: '40px 24px' }}>
      <Link href={`/dashboard/organizations/${params.organizationId}/restaurants`}>
        ← Back to Restaurants
      </Link>
      <Card style={{ marginTop: '16px' }}>
        <CardHeader>
          {isOnboarding && (
            <Badge variant="primary" style={{ width: 'fit-content', marginBottom: '6px' }}>
              Step 2 of 2 · Launch Setup
            </Badge>
          )}
          <CardTitle>{isOnboarding ? 'Add Your First Restaurant' : 'Create Restaurant'}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
            {auth && auth.status === 'unauthenticated' && (
              <Alert variant="info">
                Please{' '}
                <Link
                  href={`/login?next=/dashboard/organizations/${params.organizationId}/restaurants/new`}
                >
                  sign in
                </Link>{' '}
                before creating a restaurant.
              </Alert>
            )}
            {error && <Alert variant="destructive">{error}</Alert>}
            <label style={{ display: 'grid', gap: '6px' }}>
              <span>Restaurant Name</span>
              <Input
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setName(next);
                  if (!slugTouched) setSlug(toSlug(next));
                }}
                placeholder="Spice Garden"
                required
              />
            </label>
            <label style={{ display: 'grid', gap: '6px' }}>
              <span>Slug</span>
              <Input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="spice-garden"
                required
              />
            </label>
            <label style={{ display: 'grid', gap: '6px' }}>
              <span>IANA Time Zone</span>
              <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
            </label>
            <Button
              type="submit"
              loading={submitting}
              disabled={auth?.status === 'unauthenticated'}
            >
              Create Restaurant
            </Button>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}

export default function NewRestaurantPage() {
  return (
    <Suspense
      fallback={
        <Container size="sm" style={{ padding: '40px 24px' }}>
          Loading...
        </Container>
      }
    >
      <NewRestaurantForm />
    </Suspense>
  );
}
