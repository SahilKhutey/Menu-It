'use client';

import { useCallback, useEffect, useMemo, useState, use } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Select,
  Stack,
} from '@menu-it/ui';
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
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadActivity = useCallback(async () => {
    if (status === 'loading') return;
    if (!accessToken) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await businessContextService.listOrgActivity(
        accessToken,
        params.organizationId,
        50,
      );
      setEvents(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load activity.');
    } finally {
      setLoading(false);
    }
  }, [status, accessToken, params.organizationId]);

  useEffect(() => {
    setEvents([]);
    setEntityFilter('ALL');
    void loadActivity();
  }, [loadActivity]);

  const entityTypes = useMemo(
    () => Array.from(new Set(events.map((ev) => ev.entity_type))).sort(),
    [events],
  );
  const filteredEvents =
    entityFilter === 'ALL' ? events : events.filter((ev) => ev.entity_type === entityFilter);

  return (
    <PageContainer
      title="Business Activity History"
      description="Audit trail of organization, restaurant, branch, and membership operations."
      breadcrumbs={[
        { label: 'Organizations', href: '/dashboard/organizations' },
        { label: 'Overview', href: `/dashboard/organizations/${params.organizationId}` },
        { label: 'Activity' },
      ]}
      actions={
        accessToken ? (
          <Button variant="outline" loading={loading} onClick={() => void loadActivity()}>
            Refresh
          </Button>
        ) : undefined
      }
    >
      {loading && <LoadingState message="Loading activity history..." />}
      {!loading && !accessToken && (
        <Alert variant="info" title="Sign in required">
          Please{' '}
          <Link
            href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}/activity`)}`}
          >
            sign in
          </Link>{' '}
          to view organization activity history.
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      {!loading && !error && accessToken && (
        <Card>
          <CardHeader>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <CardTitle>Recent Events ({filteredEvents.length})</CardTitle>
              {(entityTypes.length > 1 || entityFilter !== 'ALL') && (
                <div style={{ minWidth: 180 }}>
                  <Select
                    label="Entity Type"
                    value={entityFilter}
                    onChange={(e) => setEntityFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Entities' },
                      ...entityTypes.map((type) => ({ value: type, label: type })),
                    ]}
                  />
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {filteredEvents.length === 0 ? (
              <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                No activity recorded yet.
              </p>
            ) : (
              <Stack gap="sm">
                {filteredEvents.map((ev) => (
                  <div
                    key={ev.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      padding: '8px 0',
                      borderBottom: '1px solid var(--border)',
                      flexWrap: 'wrap',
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
                        {ev.entity_type} · {new Date(ev.created_at).toLocaleString()}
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
