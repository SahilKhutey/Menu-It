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
  Select,
  Stack,
} from '@menu-it/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface TimeIntervalState {
  opensAt: string;
  closesAt: string;
}

interface DayScheduleState {
  isClosed: boolean;
  intervals: TimeIntervalState[];
}

function makeDefaultSchedule(): Record<number, DayScheduleState> {
  const initial: Record<number, DayScheduleState> = {};
  for (let i = 0; i < 7; i += 1) {
    initial[i] = { isClosed: false, intervals: [{ opensAt: '09:00', closesAt: '22:00' }] };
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
  const [exceptions, setExceptions] = useState<
    Array<{ id: string; exception_date: string; exception_type: string; reason?: string | null }>
  >([]);
  const [excDate, setExcDate] = useState('');
  const [excType, setExcType] = useState<'closed' | 'special_hours'>('closed');
  const [excReason, setExcReason] = useState('');
  const [excOpen, setExcOpen] = useState('10:00');
  const [excClose, setExcClose] = useState('18:00');
  const [saving, setSaving] = useState(false);
  const [savingException, setSavingException] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; date: string } | null>(null);
  const [removingException, setRemovingException] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exceptionError, setExceptionError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  useEffect(() => {
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) return;
    if (orgCtx && !orgCtx.activeOrganization) return;

    let cancelled = false;
    setError(null);
    setExceptionError(null);
    setStatus(null);
    setSchedule(makeDefaultSchedule());
    setExceptions([]);

    restaurantConfigApi
      .getHours(params.restaurantId, reqCtx)
      .then((res) => {
        if (cancelled || !res.data || res.data.length === 0) return;
        const grouped: Record<number, DayScheduleState> = {};
        for (const row of res.data) {
          const existing = grouped[row.day_of_week] ?? { isClosed: row.is_closed, intervals: [] };
          existing.isClosed = row.is_closed;
          if (!row.is_closed && row.opens_at && row.closes_at) {
            existing.intervals.push({
              opensAt: toInputTime(row.opens_at, '09:00'),
              closesAt: toInputTime(row.closes_at, '22:00'),
            });
          }
          grouped[row.day_of_week] = existing;
        }
        const next = makeDefaultSchedule();
        for (let i = 0; i < 7; i += 1) {
          if (grouped[i]) {
            next[i] = {
              isClosed: grouped[i].isClosed,
              intervals:
                grouped[i].intervals.length > 0
                  ? grouped[i].intervals
                  : [{ opensAt: '09:00', closesAt: '22:00' }],
            };
          }
        }
        setSchedule(next);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load weekly schedule.');
      });
    restaurantConfigApi
      .listScheduleExceptions(params.restaurantId, reqCtx)
      .then((res) => {
        if (!cancelled) setExceptions(res.data ?? []);
      })
      .catch((err) => {
        if (!cancelled)
          setExceptionError(
            err instanceof Error ? err.message : 'Unable to load holiday exceptions.',
          );
      });
    return () => {
      cancelled = true;
    };
  }, [params.restaurantId, auth?.status, auth?.accessToken, orgCtx?.activeOrganization?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async () => {
    if (saving || isPending) return;
    for (let idx = 0; idx < 7; idx += 1) {
      const day = schedule[idx];
      if (!day || day.isClosed) continue;
      for (const iv of day.intervals) {
        if (iv.opensAt === iv.closesAt) {
          setError(
            `${WEEKDAYS[idx]}: opening and closing times cannot be identical (${iv.opensAt}).`,
          );
          return;
        }
      }
    }
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.replaceHours(
        params.restaurantId,
        WEEKDAYS.map((_, idx) => {
          const day = schedule[idx] ?? {
            isClosed: false,
            intervals: [{ opensAt: '09:00', closesAt: '22:00' }],
          };
          return {
            day_of_week: idx,
            is_closed: day.isClosed,
            intervals: day.isClosed
              ? []
              : day.intervals.map((iv) => ({
                  opens_at: toApiTime(iv.opensAt),
                  closes_at: toApiTime(iv.closesAt),
                  closes_next_day: iv.closesAt < iv.opensAt,
                })),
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
      description="Configure weekly operating days, split shifts, opening/closing times, and closed overrides."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Business Hours' },
      ]}
    >
      <Stack gap="md">
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`/dashboard/restaurants/${params.restaurantId}/settings/hours`)}`}
            >
              sign in
            </Link>{' '}
            to configure operating hours.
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
                  intervals: [{ opensAt: '09:00', closesAt: '22:00' }],
                };
                return (
                  <div
                    key={day}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px',
                      paddingBottom: '10px',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <span style={{ fontWeight: 500, minWidth: '100px', paddingTop: 6 }}>{day}</span>
                    {!row.isClosed && (
                      <div style={{ display: 'grid', gap: 8 }}>
                        {row.intervals.map((iv, ivIdx) => (
                          <div
                            key={`${day}-${ivIdx}`}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-end',
                              gap: '8px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <Input
                              label={
                                ivIdx === 0 ? `${day} opens` : `${day} shift ${ivIdx + 1} opens`
                              }
                              type="time"
                              value={iv.opensAt}
                              onChange={(e) =>
                                setSchedule((prev) => ({
                                  ...prev,
                                  [idx]: {
                                    ...row,
                                    intervals: row.intervals.map((item, j) =>
                                      j === ivIdx ? { ...item, opensAt: e.target.value } : item,
                                    ),
                                  },
                                }))
                              }
                            />
                            <Input
                              label={
                                ivIdx === 0 ? `${day} closes` : `${day} shift ${ivIdx + 1} closes`
                              }
                              type="time"
                              value={iv.closesAt}
                              onChange={(e) =>
                                setSchedule((prev) => ({
                                  ...prev,
                                  [idx]: {
                                    ...row,
                                    intervals: row.intervals.map((item, j) =>
                                      j === ivIdx ? { ...item, closesAt: e.target.value } : item,
                                    ),
                                  },
                                }))
                              }
                            />
                            {row.intervals.length > 1 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setSchedule((prev) => ({
                                    ...prev,
                                    [idx]: {
                                      ...row,
                                      intervals: row.intervals.filter((_, j) => j !== ivIdx),
                                    },
                                  }))
                                }
                              >
                                Remove shift
                              </Button>
                            )}
                          </div>
                        ))}
                        <div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setSchedule((prev) => ({
                                ...prev,
                                [idx]: {
                                  ...row,
                                  intervals: [
                                    ...row.intervals,
                                    { opensAt: '18:00', closesAt: '22:00' },
                                  ],
                                },
                              }))
                            }
                          >
                            + Add split shift
                          </Button>
                        </div>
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
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Button onClick={handleSave} loading={saving} disabled={isPending}>
                  Save Weekly Hours
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const monday = schedule[0] ?? {
                      isClosed: false,
                      intervals: [{ opensAt: '09:00', closesAt: '22:00' }],
                    };
                    const copied: Record<number, DayScheduleState> = {};
                    for (let i = 0; i < 7; i += 1) {
                      copied[i] = {
                        isClosed: monday.isClosed,
                        intervals: monday.intervals.map((iv) => ({ ...iv })),
                      };
                    }
                    setSchedule(copied);
                    notify({
                      title: 'Copied Monday schedule to all days',
                      description: 'Review any exceptions and click Save Weekly Hours.',
                      variant: 'info',
                    });
                  }}
                >
                  Copy Monday to All Days
                </Button>
              </div>
            </Stack>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Holiday &amp; Special Hour Exceptions</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              {exceptionError && <Alert variant="destructive">{exceptionError}</Alert>}
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                <Input
                  label="Date"
                  type="date"
                  value={excDate}
                  onChange={(e) => setExcDate(e.target.value)}
                />
                <Select
                  label="Type"
                  value={excType}
                  onChange={(e) => setExcType(e.target.value as 'closed' | 'special_hours')}
                  options={[
                    { value: 'closed', label: 'Closed all day' },
                    { value: 'special_hours', label: 'Special hours' },
                  ]}
                />
                {excType === 'special_hours' && (
                  <>
                    <Input
                      label="Opens"
                      type="time"
                      value={excOpen}
                      onChange={(e) => setExcOpen(e.target.value)}
                    />
                    <Input
                      label="Closes"
                      type="time"
                      value={excClose}
                      onChange={(e) => setExcClose(e.target.value)}
                    />
                  </>
                )}
                <Input
                  label="Reason (optional)"
                  placeholder="Diwali, maintenance..."
                  value={excReason}
                  onChange={(e) => setExcReason(e.target.value)}
                />
                <Button
                  loading={savingException}
                  disabled={!excDate || isPending || savingException}
                  onClick={async () => {
                    if (!excDate || savingException) return;
                    if (excType === 'special_hours' && excOpen === excClose) {
                      setExceptionError('Special hour opening and closing times cannot match.');
                      return;
                    }
                    setExceptionError(null);
                    setSavingException(true);
                    try {
                      await restaurantConfigApi.upsertScheduleException(
                        params.restaurantId,
                        {
                          exception_date: excDate,
                          exception_type: excType,
                          reason: excReason.trim() || null,
                          intervals:
                            excType === 'special_hours'
                              ? [
                                  {
                                    opens_at: toApiTime(excOpen),
                                    closes_at: toApiTime(excClose),
                                    closes_next_day: excClose < excOpen,
                                  },
                                ]
                              : [],
                        },
                        reqCtx,
                      );
                      const refreshed = await restaurantConfigApi.listScheduleExceptions(
                        params.restaurantId,
                        reqCtx,
                      );
                      setExceptions(refreshed.data ?? []);
                      setExcDate('');
                      setExcReason('');
                      notify({ title: 'Holiday exception saved', variant: 'success' });
                    } catch (err) {
                      setExceptionError(
                        err instanceof Error ? err.message : 'Unable to save exception.',
                      );
                    } finally {
                      setSavingException(false);
                    }
                  }}
                >
                  Save Exception
                </Button>
              </div>
              {exceptions.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                  No holiday or special-hour exceptions configured.
                </p>
              ) : (
                <Stack gap="xs">
                  {exceptions.map((ex) => (
                    <div
                      key={ex.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 0',
                        borderBottom: '1px solid var(--border)',
                        gap: 10,
                      }}
                    >
                      <span>
                        <strong>{ex.exception_date}</strong> · {ex.exception_type}
                        {ex.reason ? ` — ${ex.reason}` : ''}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={removingException}
                        onClick={() => setRemoveTarget({ id: ex.id, date: ex.exception_date })}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </Stack>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Stack>

      <ConfirmDialog
        open={removeTarget !== null}
        destructive
        loading={removingException}
        title={removeTarget ? `Remove exception on ${removeTarget.date}?` : 'Remove exception?'}
        description="The restaurant will revert to its regular weekly schedule for this date."
        confirmLabel="Remove exception"
        onConfirm={async () => {
          if (!removeTarget || removingException) return;
          setRemovingException(true);
          setExceptionError(null);
          try {
            await restaurantConfigApi.deleteScheduleException(
              params.restaurantId,
              removeTarget.id,
              reqCtx,
            );
            setExceptions((prev) => prev.filter((item) => item.id !== removeTarget.id));
            notify({ title: 'Exception removed', variant: 'info' });
          } catch (err) {
            setExceptionError(err instanceof Error ? err.message : 'Unable to delete exception.');
          } finally {
            setRemoveTarget(null);
            setRemovingException(false);
          }
        }}
        onCancel={() => setRemoveTarget(null)}
      />
    </PageContainer>
  );
}
