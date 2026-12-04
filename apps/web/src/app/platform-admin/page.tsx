'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Badge, Button, Card, EmptyState, SkipLink } from '@menu-it/ui';
import { analyticsAdminApi } from '@/lib/api/analytics-admin';

export default function PlatformAdminPage() {
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [tenants, setTenants] = useState<Array<Record<string, unknown>>>([]);
  const [incidents, setIncidents] = useState<Array<Record<string, unknown>>>([]);
  const [auditEvents, setAuditEvents] = useState<Array<Record<string, unknown>>>([]);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    Promise.allSettled([
      analyticsAdminApi.getPlatformOverview(),
      analyticsAdminApi.listPlatformTenants(),
      analyticsAdminApi.listIncidents(),
      analyticsAdminApi.listPlatformAudit(),
    ]).then(([ov, tn, inc, aud]) => {
      if (ov.status === 'fulfilled') setOverview(ov.value);
      else setAuthError(true);
      if (tn.status === 'fulfilled') setTenants(tn.value);
      if (inc.status === 'fulfilled') setIncidents(inc.value);
      if (aud.status === 'fulfilled') setAuditEvents(aud.value);
    });
  }, []);

  if (authError) {
    return (
      <>
        <SkipLink />
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl p-6">
          <h1 className="mb-4 text-2xl font-bold">Menu-It Platform Control Center</h1>
          <EmptyState
            title="Platform Admin Access Required"
            description="Sign in with an active PlatformMembership role to access the Menu-It Control Center."
            action={
              <Link href="/login" className="primary-button">
                Sign in
              </Link>
            }
          />
        </main>
      </>
    );
  }

  return (
    <>
      <SkipLink />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-bold">Menu-It Platform Control Center</h1>
          <p className="text-sm text-slate-600">
            Centralized tenant lifecycle, subscription oversight, platform incidents, and security
            audit.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Tenants</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.total_tenants ?? 0}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Active Tenants</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.active_tenants ?? 0}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Active Subscriptions</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.active_subscriptions ?? 0}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Open Incidents</div>
            <div className="mt-1 text-2xl font-semibold">{overview?.open_incidents ?? 0}</div>
          </Card>
        </div>

        <Card className="space-y-3 p-4">
          <h2 className="text-lg font-semibold">Tenants</h2>
          <div className="divide-y">
            {tenants.map((t) => (
              <div key={String(t.id)} className="flex items-center justify-between py-2">
                <div>
                  <div className="font-medium">{String(t.name)}</div>
                  <div className="text-xs text-slate-500">{String(t.slug)}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{String(t.status)}</Badge>
                  {t.status === 'active' ? (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        analyticsAdminApi.suspendTenant(String(t.id), 'Administrative review')
                      }
                    >
                      Suspend
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        analyticsAdminApi.reactivateTenant(String(t.id), 'Review cleared')
                      }
                    >
                      Reactivate
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="space-y-2 p-4">
            <h2 className="text-lg font-semibold">Platform Incidents</h2>
            {incidents.length === 0 ? (
              <p className="text-sm text-slate-500">No active incidents.</p>
            ) : (
              incidents.map((i) => (
                <div key={String(i.id)} className="flex items-center justify-between text-sm">
                  <span>{String(i.title)}</span>
                  <Badge>{String(i.status)}</Badge>
                </div>
              ))
            )}
          </Card>

          <Card className="space-y-2 p-4">
            <h2 className="text-lg font-semibold">Recent Security Audit</h2>
            {auditEvents.length === 0 ? (
              <p className="text-sm text-slate-500">No audit events recorded.</p>
            ) : (
              auditEvents.slice(0, 10).map((a) => (
                <div key={String(a.id)} className="flex items-center justify-between text-sm">
                  <span>{String(a.action)}</span>
                  <Badge>{String(a.outcome)}</Badge>
                </div>
              ))
            )}
          </Card>
        </div>
      </main>
    </>
  );
}
