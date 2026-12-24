'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { RestaurantSummary } from '@menu-it/shared-types';
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  EmptyState,
} from '@menu-it/ui';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { listOrgRestaurants } from '@/services/org-api';

export default function OrganizationRestaurantsPage() {
  const params = useParams<{ organizationId: string }>();
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!params.organizationId) {
      setLoading(false);
      return;
    }
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) {
      setRestaurants([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setError(null);
    setRestaurants([]);
    setLoading(true);
    listOrgRestaurants(params.organizationId, auth?.accessToken ?? undefined)
      .then((res) => {
        if (!cancelled) setRestaurants(res.data?.items ?? []);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load restaurants.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [params.organizationId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Container size="lg" style={{ padding: '40px 24px' }}>
      <Link href={`/dashboard/organizations/${params.organizationId}`}>← Back to Organization</Link>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          margin: '16px 0 24px',
        }}
      >
        <h1>Restaurants</h1>
        <Link
          href={`/dashboard/organizations/${params.organizationId}/restaurants/new`}
          className="primary-button"
        >
          New Restaurant
        </Link>
      </div>

      {loading && <p>Loading restaurants...</p>}
      {!loading && auth && !auth.accessToken && (
        <Alert variant="info">
          Please{' '}
          <Link
            href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}/restaurants`)}`}
          >
            sign in
          </Link>{' '}
          to manage restaurants.
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      {!loading && !error && (!auth || auth.accessToken) && restaurants.length === 0 && (
        <EmptyState
          title="No restaurants yet"
          description="Create your first restaurant brand under this organization."
          action={
            <Link
              href={`/dashboard/organizations/${params.organizationId}/restaurants/new`}
              className="primary-button"
            >
              New Restaurant
            </Link>
          }
        />
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '16px',
        }}
      >
        {restaurants.map((r) => (
          <Card key={r.id}>
            <CardHeader>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <CardTitle>{r.name}</CardTitle>
                <Badge variant={r.status === 'active' ? 'primary' : 'default'}>{r.status}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <p>
                Slug: {r.slug} · TZ: {r.timezone}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px' }}>
                <Link
                  href={`/dashboard/restaurants/${r.id}/settings`}
                  onClick={() => orgCtx?.setSelectedRestaurantId(r.id)}
                >
                  Settings →
                </Link>
                <Link href="/menus" onClick={() => orgCtx?.setSelectedRestaurantId(r.id)}>
                  Menus →
                </Link>
                <Link href="/publishing" onClick={() => orgCtx?.setSelectedRestaurantId(r.id)}>
                  Publishing →
                </Link>
                <Link
                  href={`/dashboard/organizations/${params.organizationId}/restaurants/${r.id}/branches`}
                  onClick={() => orgCtx?.setSelectedRestaurantId(r.id)}
                  aria-label={`Manage branches for ${r.name}`}
                >
                  Branches →
                </Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </Container>
  );
}
