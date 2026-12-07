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
  Input,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface DayScheduleState {
  isClosed: boolean;
  opensAt: string;
  closesAt: string;
}

function makeDefaultSchedule(): Record<number, DayScheduleState> {
  const initial: Record<number, DayScheduleState> = {};
  for (let i = 0; i < 7; i += 1) {
    initial[i] = { isClosed: false, opensAt: '09:00', closesAt: '22:00' };
  }
  return initial;
}

function toInputTime(val?: string | null, fallback = '09:00'): string {
  if (!val) return fallback;
  return val.slice(0, 5);
}

function toApiTime(val: string): string {
  return val.length === 5 ? `${val}:00` : val;
}

export default function RestaurantHoursSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const [schedule, setSchedule] = useState<Record<number, DayScheduleState>>(makeDefaultSchedule);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  useEffect(() => {
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) return;
    if (orgCtx && !orgCtx.activeOrganization) return;

    setError(null);
    restaurantConfigApi
      .getHours(params.restaurantId, reqCtx)
      .then((res) => {
        if (!res.data || res.data.length === 0) return;
        const next = makeDefaultSchedule();
        for (const row of res.data) {
          next[row.day_of_week] = {
            isClosed: row.is_closed,
            opensAt: toInputTime(row.opens_at, '09:00'),
            closesAt: toInputTime(row.closes_at, '22:00'),
          };
        }
        setSchedule(next);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load weekly schedule.'),
      );
  }, [params.restaurantId, auth?.status, auth?.accessToken, orgCtx?.activeOrganization?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (saving || isPending) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.replaceHours(
        params.restaurantId,
        WEEKDAYS.map((_, idx) => {
          const day = schedule[idx] ?? { isClosed: false, opensAt: '09:00', closesAt: '22:00' };
          return {
            day_of_week: idx,
            is_closed: day.isClosed,
            intervals: day.isClosed
              ? []
              : [
                  {
                    opens_at: toApiTime(day.opensAt),
                    closes_at: toApiTime(day.closesAt),
                    closes_next_day: day.closesAt <= day.opensAt,
                  },
                ],
          };
        }),
        reqCtx,
      );
      setStatus('Weekly schedule saved.');
      notify({ title: 'Operating hours updated', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save weekly schedule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Business Hours"
      description="Configure weekly operating days, opening/closing times, and closed overrides."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Business Hours' },
      ]}
    >
      <Stack gap="md">
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to configure operating hours.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Weekly Operating Schedule</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              {WEEKDAYS.map((day, idx) => {
                const row = schedule[idx] ?? {
                  isClosed: false,
                  opensAt: '09:00',
                  closesAt: '22:00',
                };
                return (
                  <div
                    key={day}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px',
                      paddingBottom: '10px',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span style={{ fontWeight: 500, minWidth: '100px' }}>{day}</span>
                    {!row.isClosed && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Input
                          label={`${day} opens`}
                          type="time"
                          value={row.opensAt}
                          onChange={(e) =>
                            setSchedule((prev) => ({
                              ...prev,
                              [idx]: { ...row, opensAt: e.target.value },
                            }))
                          }
                        />
                        <Input
                          label={`${day} closes`}
                          type="time"
                          value={row.closesAt}
                          onChange={(e) =>
                            setSchedule((prev) => ({
                              ...prev,
                              [idx]: { ...row, closesAt: e.target.value },
                            }))
                          }
                        />
                      </div>
                    )}
                    <Checkbox
                      label="Closed"
                      aria-label={`${day} closed`}
                      checked={row.isClosed}
                      onChange={(e) =>
                        setSchedule((prev) => ({
                          ...prev,
                          [idx]: { ...row, isClosed: e.target.checked },
                        }))
                      }
                    />
                  </div>
                );
              })}
              <div>
                <Button onClick={handleSave} loading={saving} disabled={isPending}>
                  Save Weekly Hours
                </Button>
              </div>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
