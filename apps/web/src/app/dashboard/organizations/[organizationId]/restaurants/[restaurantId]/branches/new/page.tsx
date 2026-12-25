'use client';

import { useState, type FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Alert,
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
import { createRestaurantBranch } from '@/services/org-api';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function NewBranchPage() {
  const params = useParams<{ organizationId: string; restaurantId: string }>();
  const router = useRouter();
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting || (auth && !auth.accessToken)) return;
    setError(null);
    if (!name.trim()) {
      setError('Branch name is required.');
      return;
    }
    if (!slug.trim()) {
      setError('Branch slug is required.');
      return;
    }
    if (countryCode.trim().length !== 2) {
      setError('Country code must be a 2-letter ISO code (e.g., IN, US).');
      return;
    }
    if (!timezone.trim()) {
      setError('IANA timezone is required.');
      return;
    }
    setSubmitting(true);
    try {
      await createRestaurantBranch(
        params.restaurantId,
        params.organizationId,
        {
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          city: city.trim() || null,
          country_code: countryCode.trim().toUpperCase(),
          timezone: timezone.trim(),
        },
        auth?.accessToken ?? undefined,
      );
      await orgCtx?.refreshContext(params.organizationId);
      router.push(
        `/dashboard/organizations/${params.organizationId}/restaurants/${params.restaurantId}/branches`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create branch.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container size="sm" style={{ padding: '40px 24px' }}>
      <Link
        href={`/dashboard/organizations/${params.organizationId}/restaurants/${params.restaurantId}/branches`}
      >
        ← Back to Branches
      </Link>
      <Card style={{ marginTop: '16px' }}>
        <CardHeader>
          <CardTitle>Add Physical Branch</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
            {auth && auth.status === 'unauthenticated' && (
              <Alert variant="info">
                Please{' '}
                <Link
                  href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}/restaurants/${params.restaurantId}/branches/new`)}`}
                >
                  sign in
                </Link>{' '}
                to create a branch.
              </Alert>
            )}
            {error && <Alert variant="destructive">{error}</Alert>}
            <label style={{ display: 'grid', gap: '6px' }}>
              <span>Branch Name</span>
              <Input
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setName(next);
                  if (!slugTouched) setSlug(toSlug(next));
                }}
                placeholder="Spice Garden — Bilaspur"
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
                placeholder="bilaspur"
                required
              />
            </label>
            <label style={{ display: 'grid', gap: '6px' }}>
              <span>City</span>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Bilaspur"
              />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span>Country (ISO-2)</span>
                <Input
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  minLength={2}
                  maxLength={2}
                  required
                />
              </label>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span>IANA Time Zone</span>
                <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} required />
              </label>
            </div>
            <Button
              type="submit"
              loading={submitting}
              disabled={Boolean(auth && !auth.accessToken)}
            >
              Create Branch
            </Button>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}
