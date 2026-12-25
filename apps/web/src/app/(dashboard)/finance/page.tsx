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
  Dialog,
  DialogFooter,
  EmptyState,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { downloadTextFile } from '@/lib/format';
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

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function RestaurantFinancePage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useActiveOrganization();
  const { notify } = useToast();

  const [summary, setSummary] = useState<FinanceSummaryDTO | null>(null);
  const [payments, setPayments] = useState<PaymentIntentDTO[]>([]);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');
  const [refunds, setRefunds] = useState<RefundDTO[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDTO[]>([]);
  const [refundTarget, setRefundTarget] = useState<PaymentIntentDTO | null>(null);
  const [refundAmountMajor, setRefundAmountMajor] = useState('');
  const [refundReason, setRefundReason] = useState('Merchant refund');
  const [refundError, setRefundError] = useState<string | null>(null);
  const [submittingRefund, setSubmittingRefund] = useState(false);
  const [confirmRefund, setConfirmRefund] = useState<RefundDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleExportCsv() {
    const header = 'Type,Reference,Method,Status,Amount,Currency\n';
    const paymentRows = payments.map((p) =>
      [
        'PAYMENT',
        p.id,
        `${p.provider}/${p.method_category}`,
        p.status,
        (p.amount_minor / 100).toFixed(2),
        p.currency_code,
      ]
        .map(csvCell)
        .join(','),
    );
    const refundRows = refunds.map((r) =>
      ['REFUND', r.id, r.reason, r.status, (-r.amount_minor / 100).toFixed(2), r.currency_code]
        .map(csvCell)
        .join(','),
    );
    const summaryRow = summary
      ? [
          [
            'SUMMARY',
            'total_collected',
            '',
            'settled',
            (summary.total_collected_minor / 100).toFixed(2),
            summary.currency_code,
          ]
            .map(csvCell)
            .join(','),
          [
            'SUMMARY',
            'net_collected',
            '',
            'settled',
            (summary.net_collected_minor / 100).toFixed(2),
            summary.currency_code,
          ]
            .map(csvCell)
            .join(','),
        ]
      : [];
    downloadTextFile(
      `menu-it-finance-${new Date().toISOString().slice(0, 10)}.csv`,
      header + [...summaryRow, ...paymentRows, ...refundRows].join('\n'),
      'text/csv;charset=utf-8',
    );
    notify({ title: 'Finance CSV downloaded', variant: 'success' });
  }

  const loadFinance = useCallback(async () => {
    if (!accessToken || !activeOrganization) return;
    setLoading(true);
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
      setSummary(null);
      setPayments([]);
      setRefunds([]);
      setInvoices([]);
      setError(err instanceof Error ? err.message : 'Unable to load financial records.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization]);

  useEffect(() => {
    setSummary(null);
    setPayments([]);
    setRefunds([]);
    setInvoices([]);
    void loadFinance();
  }, [loadFinance]);

  return (
    <PageContainer
      title="Payments & Finance"
      description="Monitor online and cash collections, approve refunds, and review issued invoices."
      actions={
        <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="outline" loading={loading} onClick={() => void loadFinance()}>
            Refresh
          </Button>
          <Button variant="outline" onClick={handleExportCsv}>
            Export CSV
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            Print Summary
          </Button>
        </div>
      }
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/finance">sign in</Link> to view payments, refunds, and
            invoices.
          </Alert>
        )}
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
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <CardTitle>Recent Payments</CardTitle>
              <div className="no-print" style={{ minWidth: 170 }}>
                <Select
                  label="Status"
                  value={paymentStatusFilter}
                  onChange={(e) => setPaymentStatusFilter(e.target.value)}
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'succeeded', label: 'Succeeded' },
                    { value: 'pending', label: 'Pending' },
                    { value: 'failed', label: 'Failed' },
                  ]}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {(() => {
              const filteredPayments =
                paymentStatusFilter === 'ALL'
                  ? payments
                  : payments.filter((p) => p.status === paymentStatusFilter);
              if (filteredPayments.length === 0) {
                return (
                  <EmptyState
                    title="No matching payments"
                    description="Order payments matching this filter will appear here."
                  />
                );
              }
              return (
                <Stack gap="sm">
                  {filteredPayments.map((p) => (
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
                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                          {new Date(p.created_at).toLocaleString()}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge variant={p.status === 'succeeded' ? 'success' : 'outline'}>
                          {p.status}
                        </Badge>
                        {p.status === 'succeeded' && (
                          <Button
                            variant="outline"
                            className="no-print"
                            aria-label={`Request refund for payment ${fmt(p.amount_minor, p.currency_code)}`}
                            onClick={() => {
                              setRefundError(null);
                              setRefundTarget(p);
                              setRefundAmountMajor((p.captured_amount_minor / 100).toFixed(2));
                              setRefundReason('Merchant refund');
                            }}
                          >
                            Request Refund
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </Stack>
              );
            })()}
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
                          onClick={() => setConfirmRefund(r)}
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
                      <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        {new Date(inv.issued_at).toLocaleString()}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Badge variant={inv.status === 'paid' ? 'success' : 'outline'}>
                        {inv.status}
                      </Badge>
                      <strong>{fmt(inv.grand_total_minor, inv.currency_code)}</strong>
                    </div>
                  </div>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>
      <Dialog
        open={Boolean(refundTarget)}
        onClose={() => {
          setRefundError(null);
          setRefundTarget(null);
        }}
        title="Request refund"
        description={
          refundTarget
            ? `Payment of ${fmt(refundTarget.captured_amount_minor, refundTarget.currency_code)} (${refundTarget.provider.toUpperCase()}). Enter a partial or full amount.`
            : undefined
        }
      >
        <Stack gap="md">
          {refundError && <Alert variant="destructive">{refundError}</Alert>}
          <Input
            label={`Refund amount (${refundTarget?.currency_code ?? 'INR'})`}
            type="number"
            min="0.01"
            step="0.01"
            value={refundAmountMajor}
            onChange={(e) => setRefundAmountMajor(e.target.value)}
          />
          <Input
            label="Reason"
            value={refundReason}
            onChange={(e) => setRefundReason(e.target.value)}
            placeholder="Item unavailable, duplicate charge, etc."
          />
        </Stack>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setRefundError(null);
              setRefundTarget(null);
            }}
          >
            Cancel
          </Button>
          <Button
            loading={submittingRefund}
            onClick={async () => {
              if (!refundTarget || !accessToken || !activeOrganization) return;
              const amountMinor = Math.round(Number(refundAmountMajor) * 100);
              if (
                !Number.isFinite(amountMinor) ||
                amountMinor <= 0 ||
                amountMinor > refundTarget.captured_amount_minor
              ) {
                setRefundError('Enter a valid refund amount up to the captured payment total.');
                return;
              }
              setSubmittingRefund(true);
              setRefundError(null);
              try {
                await paymentsApi.requestRefund(
                  accessToken,
                  activeOrganization.id,
                  refundTarget.id,
                  amountMinor,
                  refundReason.trim() || 'Merchant refund',
                );
                notify({ title: 'Refund requested', variant: 'info' });
                setRefundTarget(null);
                await loadFinance();
              } catch (err) {
                setRefundError(err instanceof Error ? err.message : 'Unable to request refund.');
              } finally {
                setSubmittingRefund(false);
              }
            }}
          >
            Submit Refund Request
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(confirmRefund)}
        onClose={() => setConfirmRefund(null)}
        title="Approve refund?"
        description={
          confirmRefund
            ? `This will process a refund of ${fmt(confirmRefund.amount_minor, confirmRefund.currency_code)} (${confirmRefund.reason}).`
            : undefined
        }
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirmRefund(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = confirmRefund;
              setConfirmRefund(null);
              if (!target || !accessToken || !activeOrganization) return;
              setError(null);
              try {
                await paymentsApi.approveRefund(accessToken, activeOrganization.id, target.id);
                notify({ title: 'Refund approved & processed', variant: 'success' });
                await loadFinance();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to approve refund.');
              }
            }}
          >
            Approve Refund
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
