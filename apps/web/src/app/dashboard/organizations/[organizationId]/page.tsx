'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { OrganizationDTO } from '@menu-it/shared-types';
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  Stack,
} from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';
import { getOrganization } from '@/services/org-api';

export default function OrganizationDashboardPage() {
  const params = useParams<{ organizationId: string }>();
  const auth = useOptionalAuth();
  const [org, setOrg] = useState<OrganizationDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const hasAuthProvider = Boolean(auth);

  useEffect(() => {
    if (!params.organizationId) return;
    if (hasAuthProvider && authStatus === 'loading') return;
    if (hasAuthProvider && !authToken) {
      setOrg(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setOrg(null);
    setError(null);
    getOrganization(params.organizationId, authToken ?? undefined)
      .then((res) => {
        if (!cancelled) setOrg(res.data);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load organization.');
      });
    return () => {
      cancelled = true;
    };
  }, [params.organizationId, hasAuthProvider, authStatus, authToken]);

  return (
    <Container size="lg" style={{ padding: '40px 24px' }}>
      <Stack gap="md">
        <Link href="/dashboard/organizations">← All Organizations</Link>
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}`)}`}
            >
              sign in
            </Link>{' '}
            to manage this organization.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {org && (
          <>
            <div
              style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}
            >
              <h1 style={{ margin: 0 }}>{org.name}</h1>
              <Badge variant="primary">{org.status}</Badge>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '16px',
              }}
            >
              <Card>
                <CardHeader>
                  <CardTitle>Restaurants</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>Manage restaurant brands, settings, menus, and physical branches.</p>
                  <Link href={`/dashboard/organizations/${org.id}/restaurants`}>
                    Manage Restaurants →
                  </Link>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Team &amp; Invitations</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>Manage organization members, roles, and pending invitations.</p>
                  <Link href={`/dashboard/organizations/${org.id}/members`}>Manage Members →</Link>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Profile &amp; Settings</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>
                    Update business contact info, currency ({org.currency_code}), and time zone.
                  </p>
                  <Link href={`/dashboard/organizations/${org.id}/settings`}>
                    Organization Settings →
                  </Link>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Legal Profile</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>Configure registration details, tax identifier, and verification status.</p>
                  <Link href={`/dashboard/organizations/${org.id}/profile`}>Legal Profile →</Link>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Activity History</CardTitle>
                </CardHeader>
                <CardContent>
                  <p>Inspect organization audit events and operational history.</p>
                  <Link href={`/dashboard/organizations/${org.id}/activity`}>View Activity →</Link>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </Stack>
    </Container>
  );
}
