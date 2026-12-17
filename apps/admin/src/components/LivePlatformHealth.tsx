'use client';

import { useEffect, useState } from 'react';
import { Badge, Stack } from '@menu-it/ui';
import { platformAdminApi, type PlatformHealthReport } from '@/services/platform-admin-api';

function variantFor(state: string): 'success' | 'outline' | 'destructive' {
  if (state === 'healthy' || state === 'operational') return 'success';
  if (
    state === 'unreachable' ||
    state === 'unhealthy' ||
    state === 'unavailable' ||
    state === 'misconfigured'
  ) {
    return 'destructive';
  }
  return 'outline';
}

export function LivePlatformHealth() {
  const [report, setReport] = useState<PlatformHealthReport | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    platformAdminApi
      .getPlatformHealth()
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((e) => {
        if (active) setErr(e instanceof Error ? e.message : 'Unable to reach API.');
      });
    return () => {
      active = false;
    };
  }, []);

  if (err) {
    return <Badge variant="destructive">Unreachable ({err})</Badge>;
  }
  if (!report) {
    return <Badge variant="outline">Checking…</Badge>;
  }

  return (
    <Stack gap="xs">
      {Object.entries(report.components).map(([name, state]) => (
        <div
          key={name}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.875rem',
          }}
        >
          <span style={{ textTransform: 'capitalize' }}>{name}</span>
          <Badge variant={variantFor(state)}>{state}</Badge>
        </div>
      ))}
    </Stack>
  );
}
