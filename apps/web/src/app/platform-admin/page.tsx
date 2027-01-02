'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  EmptyState,
  Grid,
  SkipLink,
  Stack,
} from '@menu-it/ui';
import { analyticsAdminApi } from '@/lib/api/analytics-admin';
import { useOptionalAuth } from '@/hooks/useAuth';

export default function PlatformAdminPage() {
  const auth = useOptionalAuth();
  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const [overview, setOverview] = useState<Record<string, number> | null>(null);
  const [subscriptions, setSubscriptions] = useState<Record<string, unknown> | null>(null);
  const [tenants, setTenants] = useState<Array<Record<string, unknown>>>([]);
  const [incidents, setIncidents] = useState<Array<Record<string, unknown>>>([]);
  const [auditEvents, setAuditEvents] = useState<Array<Record<string, unknown>>>([]);
  const [authError, setAuthError] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);

  const loadPlatformData = useCallback(async () => {
    setLoadError(null);
    const [ov, tn, inc, aud, subs] = await Promise.allSettled([
      analyticsAdminApi.getPlatformOverview(),
      analyticsAdminApi.listPlatformTenants(),
      analyticsAdminApi.listIncidents(),
      analyticsAdminApi.listPlatformAudit(),
      analyticsAdminApi.getPlatformSubscriptions(),
    ]);
    if (ov.status === 'fulfilled') {
      setOverview(ov.value);
      setAuthError(false);
    } else {
      const msg = ov.reason instanceof Error ? ov.reason.message : '';
      const isForbidden = /401|403|unauthorized|forbidden|platform admin|access denied/i.test(msg);
      if (isForbidden) {
        setAuthError(true);
      } else {
        setAuthError(false);
        setLoadError(msg || 'Unable to load platform overview.');
      }
    }
    if (tn.status === 'fulfilled') setTenants(tn.value);
    if (inc.status === 'fulfilled') setIncidents(inc.value);
    if (aud.status === 'fulfilled') setAuditEvents(aud.value);
    if (subs.status === 'fulfilled') setSubscriptions(subs.value);
  }, []);

  useEffect(() => {
    if (authStatus !== undefined) {
      if (authStatus === 'loading') return;
      if (!authToken) {
        setAuthError(true);
        return;
      }
    }
    void loadPlatformData();
  }, [authStatus, authToken, loadPlatformData]);

  async function handleTenantAction(
    tenantId: string,
    tenantName: string,
    action: 'suspend' | 'reactivate',
  ) {
    if (busyTenantId) return;
    setActionError(null);
    setStatusMessage(null);
    setBusyTenantId(tenantId);
    try {
      if (action === 'suspend') {
        await analyticsAdminApi.suspendTenant(tenantId, 'Administrative review');
        setStatusMessage(`Suspended tenant ${tenantName}.`);
      } else {
        await analyticsAdminApi.reactivateTenant(tenantId, 'Review cleared');
        setStatusMessage(`Reactivated tenant ${tenantName}.`);
      }
      await loadPlatformData();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : `Unable to ${action} tenant ${tenantName}.`,
      );
    } finally {
      setBusyTenantId(null);
    }
  }

  if (authError) {
    return (
      <>
        <SkipLink />
        <main id="main-content" tabIndex={-1}>
          <Container size="lg" style={{ padding: '24px' }}>
            <h1 style={{ margin: '0 0 16px' }}>Menu-It Platform Control Center</h1>
            <EmptyState
              title="Platform Admin Access Required"
              description="Sign in with an active PlatformMembership role to access the Menu-It Control Center."
              action={
                <Link href="/login?next=/platform-admin" className="primary-button">
                  Sign in
                </Link>
              }
            />
          </Container>
        </main>
      </>
    );
  }

  return (
    <>
      <SkipLink />
      <main id="main-content" tabIndex={-1}>
        <Container size="lg" style={{ padding: '24px' }}>
          <Stack gap="lg">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <h1 style={{ margin: '0 0 6px' }}>Menu-It Platform Control Center</h1>
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-sm)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  Centralized tenant lifecycle, subscription oversight, platform incidents, and
                  security audit.
                </p>
              </div>
              <Button variant="outline" onClick={() => void loadPlatformData()}>
                Refresh
              </Button>
            </div>

            {loadError && <Alert variant="destructive">{loadError}</Alert>}
            {actionError && <Alert variant="destructive">{actionError}</Alert>}
            {statusMessage && <Alert variant="success">{statusMessage}</Alert>}

            <Grid minColumnWidth="200px" gap="md">
              <Card>
                <CardHeader>
                  <CardTitle>Total Tenants</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                    {overview?.total_tenants ?? 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Active Tenants</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                    {overview?.active_tenants ?? 0}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Active Subscriptions</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                    {overview?.active_subscriptions ?? 0}
                  </div>
                  {subscriptions &&
                    subscriptions.mrr_minor_by_currency !== null &&
                    typeof subscriptions.mrr_minor_by_currency === 'object' && (
                      <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 4 }}>
                        {Object.entries(
                          subscriptions.mrr_minor_by_currency as Record<string, number>,
                        )
                          .map(([cur, amt]) => `${cur} ${(amt / 100).toFixed(2)} MRR`)
                          .join(' · ') || 'No recurring revenue'}
                      </div>
                    )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Open Incidents</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>
                    {overview?.open_incidents ?? 0}
                  </div>
                </CardContent>
              </Card>
            </Grid>

            <Card>
              <CardHeader>
                <CardTitle>Tenants</CardTitle>
              </CardHeader>
              <CardContent>
                {tenants.length === 0 ? (
                  <p
                    style={{
                      margin: 0,
                      fontSize: 'var(--text-sm)',
                      color: 'var(--muted-foreground)',
                    }}
                  >
                    No tenants registered.
                  </p>
                ) : (
                  <Stack gap="sm">
                    {tenants.map((t) => {
                      const tenantId = String(t.id);
                      const tenantName = String(t.name);
                      const isActive = t.status === 'active';
                      return (
                        <div
                          key={tenantId}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px',
                            flexWrap: 'wrap',
                            padding: '8px 0',
                            borderBottom: '1px solid var(--border)',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600 }}>{tenantName}</div>
                            <div
                              style={{
                                fontSize: 'var(--text-xs)',
                                color: 'var(--muted-foreground)',
                              }}
                            >
                              {String(t.slug)}
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Badge variant={isActive ? 'success' : 'outline'}>
                              {String(t.status)}
                            </Badge>
                            {isActive ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                loading={busyTenantId === tenantId}
                                disabled={Boolean(busyTenantId)}
                                aria-label={`Suspend tenant ${tenantName}`}
                                onClick={() =>
                                  void handleTenantAction(tenantId, tenantName, 'suspend')
                                }
                              >
                                Suspend
                              </Button>
                            ) : (
                              <Button
                                variant="secondary"
                                size="sm"
                                loading={busyTenantId === tenantId}
                                disabled={Boolean(busyTenantId)}
                                aria-label={`Reactivate tenant ${tenantName}`}
                                onClick={() =>
                                  void handleTenantAction(tenantId, tenantName, 'reactivate')
                                }
                              >
                                Reactivate
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </Stack>
                )}
              </CardContent>
            </Card>

            <Grid minColumnWidth="280px" gap="md">
              <Card>
                <CardHeader>
                  <CardTitle>Platform Incidents</CardTitle>
                </CardHeader>
                <CardContent>
                  {incidents.length === 0 ? (
                    <p
                      style={{
                        margin: 0,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--muted-foreground)',
                      }}
                    >
                      No active incidents.
                    </p>
                  ) : (
                    <Stack gap="xs">
                      {incidents.map((i) => (
                        <div
                          key={String(i.id)}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 'var(--text-sm)',
                          }}
                        >
                          <span>{String(i.title)}</span>
                          <Badge>{String(i.status)}</Badge>
                        </div>
                      ))}
                    </Stack>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Recent Security Audit</CardTitle>
                </CardHeader>
                <CardContent>
                  {auditEvents.length === 0 ? (
                    <p
                      style={{
                        margin: 0,
                        fontSize: 'var(--text-sm)',
                        color: 'var(--muted-foreground)',
                      }}
                    >
                      No audit events recorded.
                    </p>
                  ) : (
                    <Stack gap="xs">
                      {auditEvents.slice(0, 10).map((a) => (
                        <div
                          key={String(a.id)}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: 'var(--text-sm)',
                          }}
                        >
                          <span>{String(a.action)}</span>
                          <Badge>{String(a.outcome)}</Badge>
                        </div>
                      ))}
                    </Stack>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Stack>
        </Container>
      </main>
    </>
  );
}
