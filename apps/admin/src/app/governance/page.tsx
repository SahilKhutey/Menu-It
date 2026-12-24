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
  Dialog,
  DialogFooter,
  EmptyState,
  Input,
  Select,
  Spinner,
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
  const [incComponent, setIncComponent] = useState('api');
  const [incSummary, setIncSummary] = useState('');
  const [creatingIncident, setCreatingIncident] = useState(false);
  const [resolvingIncidentId, setResolvingIncidentId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [invoiceConfirm, setInvoiceConfirm] = useState<PlatformInvoiceSummary | null>(null);
  const [complianceConfirm, setComplianceConfirm] = useState<ComplianceRequestSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!auth?.accessToken) {
      setIncidents([]);
      setInvoices([]);
      setCompliance([]);
      setAudit([]);
      setMessage(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [inc, inv, comp, aud] = await Promise.allSettled([
        platformAdminApi.listIncidents(auth.accessToken),
        platformAdminApi.listInvoices(auth.accessToken),
        platformAdminApi.listComplianceRequests(auth.accessToken),
        platformAdminApi.listAuditEvents(auth.accessToken),
      ]);
      const failures: string[] = [];
      if (inc.status === 'fulfilled') setIncidents(inc.value);
      else failures.push('incidents');
      if (inv.status === 'fulfilled') setInvoices(inv.value);
      else failures.push('invoices');
      if (comp.status === 'fulfilled') setCompliance(comp.value);
      else failures.push('compliance requests');
      if (aud.status === 'fulfilled') setAudit(aud.value);
      else failures.push('audit events');
      if (failures.length > 0) {
        setError(`Failed to load: ${failures.join(', ')}.`);
      }
    } finally {
      setLoading(false);
    }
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
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h1 style={{ margin: '0 0 6px' }}>Governance, Billing &amp; Audit</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
              Manage incidents, settle SaaS invoices, fulfill compliance requests, and review
              security audit events.
            </p>
          </div>
          {auth?.accessToken && (
            <Button variant="outline" loading={loading} onClick={() => void loadAll()}>
              Refresh
            </Button>
          )}
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}

        {auth?.status === 'loading' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '16px 0' }}>
            <Spinner />
            <span>Checking session...</span>
          </div>
        ) : !auth?.accessToken ? (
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
                      placeholder="Incident title"
                      value={incTitle}
                      onChange={(e) => setIncTitle(e.target.value)}
                    />
                    <Input
                      label="Component"
                      placeholder="api, web, worker"
                      value={incComponent}
                      onChange={(e) => setIncComponent(e.target.value)}
                    />
                    <Input
                      label="Summary"
                      placeholder="Impact and mitigation notes"
                      value={incSummary}
                      onChange={(e) => setIncSummary(e.target.value)}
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
                      loading={creatingIncident}
                      disabled={creatingIncident}
                      onClick={async () => {
                        if (creatingIncident) return;
                        setError(null);
                        setMessage(null);
                        if (!incTitle.trim() || !incComponent.trim() || !incSummary.trim()) {
                          setError('Incident title, component, and summary are required.');
                          return;
                        }
                        setCreatingIncident(true);
                        try {
                          await platformAdminApi.createIncident(auth.accessToken!, {
                            title: incTitle.trim(),
                            severity: incSeverity,
                            component: incComponent.trim(),
                            summary: incSummary.trim(),
                          });
                          setIncTitle('');
                          setIncSummary('');
                          setMessage('Incident logged.');
                          await loadAll();
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to create incident.',
                          );
                        } finally {
                          setCreatingIncident(false);
                        }
                      }}
                    >
                      Log Incident
                    </Button>
                  </div>
                  {incidents.length === 0 ? (
                    <EmptyState
                      title="No incidents logged"
                      description="Platform operational incidents logged above will appear here."
                    />
                  ) : (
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
                                loading={resolvingIncidentId === inc.id}
                                disabled={resolvingIncidentId === inc.id}
                                onClick={async () => {
                                  if (resolvingIncidentId) return;
                                  setResolvingIncidentId(inc.id);
                                  setError(null);
                                  setMessage(null);
                                  try {
                                    await platformAdminApi.updateIncident(
                                      auth.accessToken!,
                                      inc.id,
                                      'RESOLVED',
                                    );
                                    setMessage(`Resolved "${inc.title}".`);
                                    await loadAll();
                                  } catch (err) {
                                    setError(
                                      err instanceof Error
                                        ? err.message
                                        : 'Unable to resolve incident.',
                                    );
                                  } finally {
                                    setResolvingIncidentId(null);
                                  }
                                }}
                              >
                                Resolve
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </Stack>
                  )}
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>SaaS Invoices ({invoices.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {invoices.length === 0 ? (
                  <EmptyState
                    title="No SaaS invoices yet"
                    description="Organization subscription invoices will appear here for reconciliation."
                  />
                ) : (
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
                              onClick={() => setInvoiceConfirm(inv)}
                            >
                              Mark Paid
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Compliance Data Requests ({compliance.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {compliance.length === 0 ? (
                  <EmptyState
                    title="No compliance requests"
                    description="Export and deletion requests submitted by users will appear here."
                  />
                ) : (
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
                              onClick={() => setComplianceConfirm(req)}
                            >
                              Complete
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </Stack>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Security Audit Events ({audit.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {audit.length === 0 ? (
                  <EmptyState
                    title="No audit events recorded"
                    description="Authentication, tenant lifecycle, and admin actions will appear here."
                  />
                ) : (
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
                )}
              </CardContent>
            </Card>
          </>
        )}
      </Stack>

      <Dialog
        open={Boolean(invoiceConfirm)}
        onClose={() => {
          if (!actionBusy) setInvoiceConfirm(null);
        }}
        title="Mark invoice as paid?"
        description={
          invoiceConfirm
            ? `Record manual settlement for ${invoiceConfirm.invoice_number} (${invoiceConfirm.currency_code} ${(invoiceConfirm.amount_minor / 100).toFixed(2)}) and activate associated entitlements?`
            : undefined
        }
      >
        <DialogFooter>
          <Button variant="outline" disabled={actionBusy} onClick={() => setInvoiceConfirm(null)}>
            Cancel
          </Button>
          <Button
            loading={actionBusy}
            onClick={async () => {
              if (!invoiceConfirm || !auth?.accessToken || actionBusy) return;
              const inv = invoiceConfirm;
              setActionBusy(true);
              setError(null);
              setMessage(null);
              try {
                await platformAdminApi.markInvoicePaid(auth.accessToken, inv.id);
                setInvoiceConfirm(null);
                setMessage(`Invoice ${inv.invoice_number} marked PAID.`);
                await loadAll();
              } catch (err) {
                setInvoiceConfirm(null);
                setError(err instanceof Error ? err.message : 'Unable to mark invoice paid.');
              } finally {
                setActionBusy(false);
              }
            }}
          >
            Confirm Paid
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(complianceConfirm)}
        onClose={() => {
          if (!actionBusy) setComplianceConfirm(null);
        }}
        title="Complete compliance request?"
        description={
          complianceConfirm
            ? `Mark ${complianceConfirm.request_type} request as COMPLETED? Confirm all data fulfillment actions are finished first.`
            : undefined
        }
      >
        <DialogFooter>
          <Button
            variant="outline"
            disabled={actionBusy}
            onClick={() => setComplianceConfirm(null)}
          >
            Cancel
          </Button>
          <Button
            loading={actionBusy}
            onClick={async () => {
              if (!complianceConfirm || !auth?.accessToken || actionBusy) return;
              const req = complianceConfirm;
              setActionBusy(true);
              setError(null);
              setMessage(null);
              try {
                await platformAdminApi.processComplianceRequest(auth.accessToken, req.id);
                setComplianceConfirm(null);
                setMessage('Compliance request marked completed.');
                await loadAll();
              } catch (err) {
                setComplianceConfirm(null);
                setError(
                  err instanceof Error ? err.message : 'Unable to process compliance request.',
                );
              } finally {
                setActionBusy(false);
              }
            }}
          >
            Mark Completed
          </Button>
        </DialogFooter>
      </Dialog>
    </AdminShell>
  );
}
