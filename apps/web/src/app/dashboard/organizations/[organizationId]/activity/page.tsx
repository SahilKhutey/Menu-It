'use client';

import { useEffect, useState, use } from 'react';
import { Alert, Badge, Card, CardContent, CardHeader, CardTitle, Stack } from '@menu-it/ui';
import { LoadingState } from '@/components/common/StateViews';
import { PageContainer } from '@/components/shell';
import { useAuth } from '@/hooks/useAuth';
import {
  businessContextService,
  type OrganizationActivityDTO,
} from '@/services/business-context.service';

export default function OrganizationActivityPage(props: {
  params: Promise<{ organizationId: string }>;
}) {
  const params = use(props.params);
  const { status, accessToken } = useAuth();
  const [events, setEvents] = useState<OrganizationActivityDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'loading') return;
    if (!accessToken) {
      setLoading(false);
      return;
    }

    businessContextService
      .listOrgActivity(accessToken, params.organizationId, 30)
      .then((res) => setEvents(res.data ?? []))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load activity.'))
      .finally(() => setLoading(false));
  }, [status, accessToken, params.organizationId]);

  return (
    <PageContainer
      title="Business Activity History"
      description="Audit trail of organization, restaurant, branch, and membership operations."
      breadcrumbs={[
        { label: 'Organizations', href: '/dashboard/organizations' },
        { label: 'Overview', href: `/dashboard/organizations/${params.organizationId}` },
        { label: 'Activity' },
      ]}
    >
      {loading && <LoadingState message="Loading activity history..." />}
      {error && <Alert variant="destructive">{error}</Alert>}
      {!loading && !error && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Events ({events.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                No activity recorded yet.
              </p>
            ) : (
              <Stack gap="sm">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <strong>{ev.event_type}</strong>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 'var(--text-xs)',
                          color: 'var(--muted-foreground)',
                        }}
                      >
                        {ev.entity_type} · {ev.created_at}
                      </p>
                    </div>
                    <Badge variant="outline">{ev.entity_type}</Badge>
                  </div>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      )}
    </PageContainer>
  );
}
