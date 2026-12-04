'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Input, Stack } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function RestaurantOperationsSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const [prepBuffer, setPrepBuffer] = useState('15');
  const [minNotice, setMinNotice] = useState('0');
  const [maxAdvance, setMaxAdvance] = useState('7');
  const [maxConcurrent, setMaxConcurrent] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    restaurantConfigApi
      .getOperations(params.restaurantId)
      .then((res) => {
        const d = res.data;
        if (!d) return;
        setPrepBuffer(String(d.preparation_buffer_minutes));
        setMinNotice(String(d.minimum_notice_minutes));
        setMaxAdvance(String(d.maximum_advance_days));
        setMaxConcurrent(d.max_concurrent_orders ? String(d.max_concurrent_orders) : '');
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load operational settings.'),
      );
  }, [params.restaurantId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.updateOperations(params.restaurantId, {
        preparation_buffer_minutes: Number(prepBuffer) || 0,
        minimum_notice_minutes: Number(minNotice) || 0,
        maximum_advance_days: Number(maxAdvance) || 0,
        max_concurrent_orders: maxConcurrent ? Number(maxConcurrent) : null,
        auto_accept_orders: false,
        holiday_behavior: 'follow_exceptions',
      });
      setStatus('Operational settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update operational settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Operational Preferences"
      description="Configure preparation lead times, advance order windows, and capacity limits."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Operational Preferences' },
      ]}
    >
      <Stack gap="md">
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Ordering Lead Times &amp; Capacity</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Input
                  label="Preparation Buffer (minutes)"
                  type="number"
                  value={prepBuffer}
                  onChange={(e) => setPrepBuffer(e.target.value)}
                />
                <Input
                  label="Minimum Notice (minutes)"
                  type="number"
                  value={minNotice}
                  onChange={(e) => setMinNotice(e.target.value)}
                />
                <Input
                  label="Maximum Advance Window (days)"
                  type="number"
                  value={maxAdvance}
                  onChange={(e) => setMaxAdvance(e.target.value)}
                />
                <Input
                  label="Max Concurrent Orders (optional)"
                  type="number"
                  value={maxConcurrent}
                  onChange={(e) => setMaxConcurrent(e.target.value)}
                />
                <div>
                  <Button type="submit" loading={saving}>
                    Save Operational Preferences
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
