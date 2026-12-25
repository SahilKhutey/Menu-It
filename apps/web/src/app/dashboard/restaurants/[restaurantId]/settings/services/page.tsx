'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Stack,
} from '@menu-it/ui';
import type { ServiceType } from '@menu-it/shared-types';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

const SERVICE_TYPES: ServiceType[] = [
  'DINE_IN',
  'TAKEAWAY',
  'PICKUP',
  'DELIVERY',
  'CURBSIDE_PICKUP',
];

export default function RestaurantServicesSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();
  const [enabledMap, setEnabledMap] = useState<Record<string, boolean>>({
    DINE_IN: true,
    TAKEAWAY: true,
    PICKUP: true,
    DELIVERY: false,
    CURBSIDE_PICKUP: false,
  });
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
    setEnabledMap({
      DINE_IN: false,
      TAKEAWAY: false,
      PICKUP: false,
      DELIVERY: false,
      CURBSIDE_PICKUP: false,
    });
    restaurantConfigApi
      .getServices(params.restaurantId, reqCtx)
      .then((res) => {
        if (cancelled) return;
        const next: Record<string, boolean> = {
          DINE_IN: false,
          TAKEAWAY: false,
          PICKUP: false,
          DELIVERY: false,
          CURBSIDE_PICKUP: false,
        };
        if (res.data && res.data.length > 0) {
          for (const row of res.data) {
            next[row.service_type] = row.enabled;
          }
        }
        setEnabledMap(next);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load service modes.');
      });
    return () => {
      cancelled = true;
    };
  }, [params.restaurantId, auth?.status, auth?.accessToken, orgCtx?.activeOrganization?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (saving || isPending) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.updateServices(
        params.restaurantId,
        SERVICE_TYPES.map((st) => ({
          service_type: st,
          enabled: Boolean(enabledMap[st]),
          requires_customer_address: st === 'DELIVERY',
        })),
        reqCtx,
      );
      setStatus('Service modes saved.');
      notify({ title: 'Service modes updated', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save service modes.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Service Modes"
      description="Enable or disable supported fulfillment channels for this restaurant."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Service Modes' },
      ]}
    >
      <Stack gap="md">
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`/dashboard/restaurants/${params.restaurantId}/settings/services`)}`}
            >
              sign in
            </Link>{' '}
            to configure service modes.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Supported Channels</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              {SERVICE_TYPES.map((st) => (
                <div
                  key={st}
                  style={{
                    paddingBottom: '8px',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <Checkbox
                    label={st.replace('_', ' ')}
                    checked={Boolean(enabledMap[st])}
                    onChange={(e) => setEnabledMap((prev) => ({ ...prev, [st]: e.target.checked }))}
                  />
                </div>
              ))}
              <div>
                <Button onClick={handleSave} loading={saving} disabled={isPending}>
                  Save Service Modes
                </Button>
              </div>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
