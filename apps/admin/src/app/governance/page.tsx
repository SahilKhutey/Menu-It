'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { AdminShell } from '@/components/AdminShell';
import { useOptionalAdminAuth } from '@/components/AdminAuthProvider';
import {
  platformAdminApi,
  type ComplianceRequestSummary,
  type PlatformAuditEventSummary,
  type PlatformIncidentSummary,
  type PlatformInvoiceSummary,
} from '@/services/platform-admin-api';

export default function AdminGovernancePage() {
  const auth = useOptionalAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [incidents, setIncidents] = useState<PlatformIncidentSummary[]>([]);
  const [invoices, setInvoices] = useState<PlatformInvoiceSummary[]>([]);
  const [compliance, setCompliance] = useState<ComplianceRequestSummary[]>([]);
  const [audit, setAudit] = useState<PlatformAuditEventSummary[]>([]);
  const [incTitle, setIncTitle] = useState('');
  const [incSeverity, setIncSeverity] = useState('MEDIUM');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!auth?.accessToken) return;
    setError(null);
    const [inc, inv, comp, aud] = await Promise.allSettled([
      platformAdminApi.listIncidents(auth.accessToken),
      platformAdminApi.listInvoices(auth.accessToken),
      platformAdminApi.listComplianceRequests(auth.accessToken),
      platformAdminApi.listAuditEvents(auth.accessToken),
    ]);
    if (inc.status === 'fulfilled') setIncidents(inc.value);
    if (inv.status === 'fulfilled') setInvoices(inv.value);
    if (comp.status === 'fulfilled') setCompliance(comp.value);
    if (aud.status === 'fulfilled') setAudit(aud.value);
  }, [auth?.accessToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!auth) return;
    setError(null);
    try {
      await auth.login(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    }
  };

  return (
    <AdminShell>
      <Stack gap="lg">
        <div>
          <h1 style={{ margin: '0 0 6px' }}>Governance, Billing &amp; Audit</h1>
          <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
            Manage incidents, settle SaaS invoices, fulfill compliance requests, and review security
            audit events.
          </p>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        {!auth?.accessToken ? (
          <Card>
            <CardHeader>
              <CardTitle>Platform Admin Sign In</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin}>
                <Stack gap="md">
                  <Input
                    label="Admin Email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="Password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <Button type="submit">Sign in</Button>
                </Stack>
              </form>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Incidents ({incidents.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="md">
                  <div
                    style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}
                  >
                    <Input
                      label="Title"
                      placeholder="Incident summary"
                      value={incTitle}
                      onChange={(e) => setIncTitle(e.target.value)}
                    />
                    <Select
                      label="Severity"
                      value={incSeverity}
                      onChange={(e) => setIncSeverity(e.target.value)}
                      options={[
                        { value: 'LOW', label: 'Low' },
                        { value: 'MEDIUM', label: 'Medium' },
                        { value: 'HIGH', label: 'High' },
                        { value: 'CRITICAL', label: 'Critical' },
                      ]}
                    />
                    <Button
                      onClick={async () => {
                        if (!incTitle.trim()) return;
                        setError(null);
                        try {
                          await platformAdminApi.createIncident(auth.accessToken!, {
                            title: incTitle.trim(),
                            severity: incSeverity,
                          });
                          setIncTitle('');
                          setMessage('Incident logged.');
                          await loadAll();
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to create incident.',
                          );
                        }
                      }}
                    >
                      Log Incident
                    </Button>
                  </div>
                  <Stack gap="xs">
                    {incidents.map((inc) => (
                      <div
                        key={inc.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          padding: '8px 0',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <span>
                          <strong>{inc.title}</strong> ({inc.severity})
                        </span>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Badge>{inc.status}</Badge>
                          {inc.status !== 'RESOLVED' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={async () => {
                                await platformAdminApi.updateIncident(
                                  auth.accessToken!,
                                  inc.id,
                                  'RESOLVED',
                                );
                                setMessage(`Resolved "${inc.title}".`);
                                await loadAll();
                              }}
                            >
                              Resolve
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </Stack>
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>SaaS Invoices ({invoices.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="xs">
                  {invoices.map((inv) => (
                    <div
                      key={inv.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 0',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <span>
                        <strong>{inv.invoice_number}</strong> · {inv.currency_code}{' '}
                        {(inv.amount_minor / 100).toFixed(2)}
                      </span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge variant={inv.status === 'PAID' ? 'success' : 'outline'}>
                          {inv.status}
                        </Badge>
                        {inv.status !== 'PAID' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await platformAdminApi.markInvoicePaid(auth.accessToken!, inv.id);
                              setMessage(`Invoice ${inv.invoice_number} marked PAID.`);
                              await loadAll();
                            }}
                          >
                            Mark Paid
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Compliance Data Requests ({compliance.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="xs">
                  {compliance.map((req) => (
                    <div
                      key={req.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 0',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <span>
                        <strong>{req.request_type}</strong> — {req.reason || 'No reason provided'}
                      </span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge>{req.status}</Badge>
                        {req.status !== 'COMPLETED' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              await platformAdminApi.processComplianceRequest(
                                auth.accessToken!,
                                req.id,
                              );
                              setMessage('Compliance request marked completed.');
                              await loadAll();
                            }}
                          >
                            Complete
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Security Audit Events ({audit.length})</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="xs">
                  {audit.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: 13,
                        padding: '6px 0',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <span>
                        <strong>{ev.event_type}</strong> ({ev.action}) ·{' '}
                        {new Date(ev.occurred_at).toLocaleString()}
                      </span>
                      <Badge variant={ev.outcome === 'success' ? 'success' : 'outline'}>
                        {ev.outcome}
                      </Badge>
                    </div>
                  ))}
                </Stack>
              </CardContent>
            </Card>
          </>
        )}
      </Stack>
    </AdminShell>
  );
}
