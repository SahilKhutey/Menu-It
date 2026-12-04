'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  paymentsApi,
  type FinanceSummaryDTO,
  type InvoiceDTO,
  type PaymentIntentDTO,
  type RefundDTO,
} from '@/services/payments-api';

function fmt(minor: number, currency = 'INR'): string {
  return `${currency} ${(minor / 100).toFixed(2)}`;
}

export default function RestaurantFinancePage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useActiveOrganization();
  const { notify } = useToast();

  const [summary, setSummary] = useState<FinanceSummaryDTO | null>(null);
  const [payments, setPayments] = useState<PaymentIntentDTO[]>([]);
  const [refunds, setRefunds] = useState<RefundDTO[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadFinance = useCallback(async () => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      const [sumRes, payRes, refRes, invRes] = await Promise.all([
        paymentsApi.getFinanceSummary(accessToken, activeOrganization.id),
        paymentsApi.listPayments(accessToken, activeOrganization.id),
        paymentsApi.listRefunds(accessToken, activeOrganization.id),
        paymentsApi.listInvoices(accessToken, activeOrganization.id),
      ]);
      setSummary(sumRes.data);
      setPayments(payRes.data ?? []);
      setRefunds(refRes.data ?? []);
      setInvoices(invRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load financial records.');
    }
  }, [accessToken, activeOrganization]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  return (
    <PageContainer
      title="Payments & Finance"
      description="Monitor online and cash collections, approve refunds, and review issued invoices."
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}

        {summary && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 12,
            }}
          >
            <Card>
              <CardContent style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                  TOTAL COLLECTED
                </div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {fmt(summary.total_collected_minor, summary.currency_code)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>ONLINE</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {fmt(summary.online_collected_minor, summary.currency_code)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>CASH</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {fmt(summary.cash_collected_minor, summary.currency_code)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>REFUNDED</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {fmt(summary.refunded_minor, summary.currency_code)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent style={{ padding: 16 }}>
                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>NET REVENUE</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                  {fmt(summary.net_collected_minor, summary.currency_code)}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Recent Payments</CardTitle>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <EmptyState title="No payments yet" description="Order payments will appear here." />
            ) : (
              <Stack gap="sm">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong>{fmt(p.amount_minor, p.currency_code)}</strong> ·{' '}
                      <span>{p.provider.toUpperCase()}</span> ({p.method_category})
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Badge variant={p.status === 'succeeded' ? 'success' : 'outline'}>
                        {p.status}
                      </Badge>
                      {p.status === 'succeeded' && (
                        <Button
                          variant="outline"
                          aria-label={`Request refund for payment ${fmt(p.amount_minor, p.currency_code)}`}
                          onClick={async () => {
                            if (!accessToken || !activeOrganization) return;
                            setError(null);
                            try {
                              await paymentsApi.requestRefund(
                                accessToken,
                                activeOrganization.id,
                                p.id,
                                p.captured_amount_minor,
                                'Merchant refund',
                              );
                              notify({ title: 'Refund requested', variant: 'info' });
                              await loadFinance();
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Unable to request refund.',
                              );
                            }
                          }}
                        >
                          Request Refund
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
            <CardTitle>Refund Queue</CardTitle>
          </CardHeader>
          <CardContent>
            {refunds.length === 0 ? (
              <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>No refund requests.</p>
            ) : (
              <Stack gap="sm">
                {refunds.map((r) => (
                  <div
                    key={r.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                    }}
                  >
                    <div>
                      <strong>{fmt(r.amount_minor, r.currency_code)}</strong> · {r.reason}
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Badge variant={r.status === 'succeeded' ? 'success' : 'outline'}>
                        {r.status}
                      </Badge>
                      {r.status === 'requested' && (
                        <Button
                          aria-label={`Approve refund ${fmt(r.amount_minor, r.currency_code)}`}
                          onClick={async () => {
                            if (!accessToken || !activeOrganization) return;
                            setError(null);
                            try {
                              await paymentsApi.approveRefund(
                                accessToken,
                                activeOrganization.id,
                                r.id,
                              );
                              notify({ title: 'Refund approved & processed', variant: 'success' });
                              await loadFinance();
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Unable to approve refund.',
                              );
                            }
                          }}
                        >
                          Approve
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
            <CardTitle>Issued Invoices</CardTitle>
          </CardHeader>
          <CardContent>
            {invoices.length === 0 ? (
              <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>No invoices issued yet.</p>
            ) : (
              <Stack gap="sm">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                    }}
                  >
                    <div>
                      <strong>{inv.invoice_number}</strong> · {inv.customer_name_snapshot}
                    </div>
                    <strong>{fmt(inv.grand_total_minor, inv.currency_code)}</strong>
                  </div>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
