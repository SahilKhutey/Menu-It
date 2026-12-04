'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { OrganizationDTO } from '@menu-it/shared-types';
import {
  Alert,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Grid,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { listOrganizations } from '@/services/org-api';

export default function OrganizationsListPage() {
  const [orgs, setOrgs] = useState<OrganizationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listOrganizations()
      .then((res) => setOrgs(res.data ?? []))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Failed to load organizations.'),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <PageContainer
      title="Organizations"
      description="Select or create a hospitality organization workspace."
      actions={
        <Link href="/onboarding/organization" className="primary-button">
          New Organization
        </Link>
      }
    >
      <Stack gap="md">
        {loading && <p>Loading organizations...</p>}
        {error && <Alert variant="destructive">{error}</Alert>}
        {!loading && !error && orgs.length === 0 && (
          <EmptyState
            title="No organizations yet"
            description="Create your first hospitality organization to manage restaurants and branches."
          />
        )}

        <Grid minColumnWidth="min(100%, 260px)" gap="md">
          {orgs.map((org) => (
            <Card key={org.id}>
              <CardHeader>
                <div
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <CardTitle>{org.name}</CardTitle>
                  <Badge variant={org.status === 'active' ? 'primary' : 'default'}>
                    {org.status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p style={{ fontSize: '14px', opacity: 0.8 }}>Slug: {org.slug}</p>
                <p style={{ fontSize: '14px', opacity: 0.8 }}>
                  {org.country_code} · {org.currency_code} · {org.timezone}
                </p>
                <div style={{ marginTop: '12px' }}>
                  <Link href={`/dashboard/organizations/${org.id}`}>Open Workspace →</Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </Grid>
      </Stack>
    </PageContainer>
  );
}
