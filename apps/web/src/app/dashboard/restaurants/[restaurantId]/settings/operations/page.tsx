'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function RestaurantOperationsSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();
  const [prepBuffer, setPrepBuffer] = useState('15');
  const [minNotice, setMinNotice] = useState('0');
  const [maxAdvance, setMaxAdvance] = useState('7');
  const [maxConcurrent, setMaxConcurrent] = useState('');
  const [autoAcceptOrders, setAutoAcceptOrders] = useState(false);
  const [holidayBehavior, setHolidayBehavior] = useState('follow_exceptions');
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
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
    setLoaded(false);
    restaurantConfigApi
      .getOperations(params.restaurantId, reqCtx)
      .then((res) => {
        if (cancelled) return;
        const d = res.data;
        if (!d) return;
        setPrepBuffer(String(d.preparation_buffer_minutes));
        setMinNotice(String(d.minimum_notice_minutes));
        setMaxAdvance(String(d.maximum_advance_days));
        setMaxConcurrent(d.max_concurrent_orders ? String(d.max_concurrent_orders) : '');
        setAutoAcceptOrders(Boolean(d.auto_accept_orders));
        setHolidayBehavior(d.holiday_behavior || 'follow_exceptions');
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load operational settings.');
      });
    return () => {
      cancelled = true;
    };
  }, [params.restaurantId, auth?.status, auth?.accessToken, orgCtx?.activeOrganization?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || isPending || !loaded) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.updateOperations(
        params.restaurantId,
        {
          preparation_buffer_minutes: Number(prepBuffer) || 0,
          minimum_notice_minutes: Number(minNotice) || 0,
          maximum_advance_days: Number(maxAdvance) || 0,
          max_concurrent_orders: maxConcurrent ? Number(maxConcurrent) : null,
          auto_accept_orders: autoAcceptOrders,
          holiday_behavior: holidayBehavior,
        },
        reqCtx,
      );
      setStatus('Operational settings saved.');
      notify({ title: 'Operational settings saved', variant: 'success' });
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
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`/dashboard/restaurants/${params.restaurantId}/settings/operations`)}`}
            >
              sign in
            </Link>{' '}
            to update operational preferences.
          </Alert>
        )}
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
                  min={0}
                  value={prepBuffer}
                  onChange={(e) => setPrepBuffer(e.target.value)}
                />
                <Input
                  label="Minimum Notice (minutes)"
                  type="number"
                  min={0}
                  value={minNotice}
                  onChange={(e) => setMinNotice(e.target.value)}
                />
                <Input
                  label="Maximum Advance Window (days)"
                  type="number"
                  min={0}
                  value={maxAdvance}
                  onChange={(e) => setMaxAdvance(e.target.value)}
                />
                <Input
                  label="Max Concurrent Orders (optional)"
                  type="number"
                  min={1}
                  value={maxConcurrent}
                  onChange={(e) => setMaxConcurrent(e.target.value)}
                />
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={autoAcceptOrders}
                    onChange={(e) => setAutoAcceptOrders(e.target.checked)}
                  />
                  Automatically accept incoming orders
                </label>
                <Select
                  label="Holiday Behavior"
                  value={holidayBehavior}
                  onChange={(e) => setHolidayBehavior(e.target.value)}
                  options={[
                    { value: 'follow_exceptions', label: 'Follow Holiday Exceptions' },
                    { value: 'always_closed', label: 'Closed on Public Holidays' },
                    { value: 'normal_hours', label: 'Follow Normal Weekly Hours' },
                  ]}
                />
                <div>
                  <Button type="submit" loading={saving} disabled={isPending || !loaded}>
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
