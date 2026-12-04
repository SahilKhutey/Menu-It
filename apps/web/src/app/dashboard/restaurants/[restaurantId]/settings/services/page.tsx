'use client';

import { useEffect, useState, use } from 'react';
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

  useEffect(() => {
    setError(null);
    restaurantConfigApi
      .getServices(params.restaurantId)
      .then((res) => {
        if (res.data && res.data.length > 0) {
          const next: Record<string, boolean> = {};
          for (const row of res.data) {
            next[row.service_type] = row.enabled;
          }
          setEnabledMap((prev) => ({ ...prev, ...next }));
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load service modes.'),
      );
  }, [params.restaurantId]);

  const handleSave = async () => {
    if (saving) return;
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
      );
      setStatus('Service modes saved.');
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
                <Button onClick={handleSave} loading={saving}>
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
