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
import { PageContainer } from '@/components/shell';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function RestaurantHoursSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const [closedDays, setClosedDays] = useState<Record<number, boolean>>({ 6: true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    restaurantConfigApi
      .getHours(params.restaurantId)
      .then((res) => {
        if (!res.data) return;
        const next: Record<number, boolean> = {};
        for (const row of res.data) {
          if (row.is_closed) next[row.day_of_week] = true;
        }
        if (Object.keys(next).length > 0) setClosedDays(next);
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load weekly schedule.'),
      );
  }, [params.restaurantId]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      await restaurantConfigApi.replaceHours(
        params.restaurantId,
        WEEKDAYS.map((_, idx) => ({
          day_of_week: idx,
          is_closed: Boolean(closedDays[idx]),
          intervals: closedDays[idx]
            ? []
            : [{ opens_at: '09:00:00', closes_at: '22:00:00', closes_next_day: false }],
        })),
      );
      setStatus('Weekly schedule saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save weekly schedule.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Business Hours"
      description="Configure weekly operating days and closed schedule overrides."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Business Hours' },
      ]}
    >
      <Stack gap="md">
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Weekly Operating Schedule</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              {WEEKDAYS.map((day, idx) => (
                <div
                  key={day}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: '8px',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <span style={{ fontWeight: 500 }}>{day}</span>
                  <Checkbox
                    label="Closed"
                    aria-label={`${day} closed`}
                    checked={Boolean(closedDays[idx])}
                    onChange={(e) =>
                      setClosedDays((prev) => ({ ...prev, [idx]: e.target.checked }))
                    }
                  />
                </div>
              ))}
              <div>
                <Button onClick={handleSave} loading={saving}>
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
