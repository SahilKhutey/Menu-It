'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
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
  Stack,
} from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import { apiConfig } from '@/config/api.config';
import { orderingApi, type OrderTrackingDTO } from '@/services/ordering-api';

const TERMINAL_ORDER_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'REJECTED']);
const PROGRESS_STEPS = ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY', 'COMPLETED'] as const;

export default function OrderTrackingPage() {
  return (
    <Suspense
      fallback={
        <PublicLayout>
          <Container size="md" style={{ padding: '40px 20px' }}>
            <p>Loading order tracking...</p>
          </Container>
        </PublicLayout>
      }
    >
      <OrderTrackingContent />
    </Suspense>
  );
}

function OrderTrackingContent() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const paymentError = searchParams.get('paymentError');

  const [tracking, setTracking] = useState<OrderTrackingDTO | null>(null);
  const [copied, setCopied] = useState(false);
  const [retryingPayment, setRetryingPayment] = useState(false);
  const [paymentRetryError, setPaymentRetryError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRetryOnlinePayment = useCallback(async () => {
    if (!params?.orderId || !token || retryingPayment) return;
    setRetryingPayment(true);
    setPaymentRetryError(null);
    try {
      const payRes = await fetch(`${apiConfig.baseUrl}/orders/${params.orderId}/payments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': crypto.randomUUID(),
          'X-Tracking-Token': token,
        },
        body: JSON.stringify({
          method_category: 'ONLINE',
          provider: 'razorpay',
          return_url: `${window.location.origin}/orders/${params.orderId}?token=${encodeURIComponent(token)}`,
        }),
      });
      if (!payRes.ok) {
        const errJson = (await payRes.json().catch(() => null)) as { detail?: string } | null;
        throw new Error(errJson?.detail || 'Online payment is currently unavailable.');
      }
      const payJson = (await payRes.json()) as {
        data?: { checkout_url?: string | null };
      };
      const rawUrl = payJson?.data?.checkout_url;
      if (!rawUrl) {
        throw new Error('Payment provider did not return a checkout link.');
      }
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Received an invalid payment checkout URL.');
      }
      window.location.href = parsed.toString();
    } catch (err) {
      setPaymentRetryError(
        err instanceof Error ? err.message : 'Unable to start online payment right now.',
      );
    } finally {
      setRetryingPayment(false);
    }
  }, [params?.orderId, token, retryingPayment]);

  const loadTracking = useCallback(async () => {
    if (!params?.orderId || !token) {
      setError('Missing order tracking token.');
      return;
    }
    setError(null);
    try {
      const res = await orderingApi.getTracking(params.orderId, token);
      setTracking(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load order tracking.');
    }
  }, [params?.orderId, token]);

  const isTerminal = Boolean(tracking && TERMINAL_ORDER_STATUSES.has(tracking.order_status));

  useEffect(() => {
    void loadTracking();
  }, [loadTracking]);

  useEffect(() => {
    if (isTerminal) return;
    const timer = setInterval(() => {
      void loadTracking();
    }, 5000);
    return () => clearInterval(timer);
  }, [loadTracking, isTerminal]);

  const currentStepIdx = tracking
    ? PROGRESS_STEPS.indexOf(
        tracking.order_status === 'SERVED' || tracking.order_status === 'DISPATCHED'
          ? 'READY'
          : (tracking.order_status as (typeof PROGRESS_STEPS)[number]),
      )
    : -1;
  const isAborted = tracking?.order_status === 'CANCELLED' || tracking?.order_status === 'REJECTED';

  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '40px 20px' }}>
        <Stack gap="lg">
          <div
            className="no-print"
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Order Tracking</h1>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {tracking && !TERMINAL_ORDER_STATUSES.has(tracking.order_status) && (
                <Badge variant="success">Live · 5s</Badge>
              )}
              <Button variant="outline" onClick={() => void loadTracking()}>
                Refresh
              </Button>
              {tracking && (
                <Button variant="outline" onClick={() => window.print()}>
                  Print Receipt
                </Button>
              )}
            </div>
          </div>

          {paymentError === 'init_failed' && tracking?.payment_status !== 'PAID' && (
            <Alert variant="destructive" title="Online payment did not start">
              <div style={{ display: 'grid', gap: 10 }}>
                <span>
                  Your order was placed, but we could not open the online payment checkout. You can
                  retry online payment below or pay at the counter.
                </span>
                {paymentRetryError && (
                  <span style={{ fontSize: 13, fontWeight: 600 }}>{paymentRetryError}</span>
                )}
                <div>
                  <Button
                    variant="outline"
                    size="sm"
                    loading={retryingPayment}
                    onClick={() => void handleRetryOnlinePayment()}
                  >
                    Retry Online Payment
                  </Button>
                </div>
              </div>
            </Alert>
          )}
          {error && <Alert variant="destructive">{error}</Alert>}

          {tracking && (
            <Card className="receipt">
              <CardHeader>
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
                    <CardTitle>Order {tracking.order_number}</CardTitle>
                    {(tracking.restaurant_name || tracking.branch_name) && (
                      <p
                        style={{
                          margin: '4px 0 0',
                          fontSize: 13,
                          color: 'var(--muted-foreground)',
                        }}
                      >
                        {tracking.restaurant_name}
                        {tracking.branch_name ? ` — ${tracking.branch_name}` : ''}
                      </p>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <Badge
                      variant={
                        tracking.order_status === 'COMPLETED'
                          ? 'success'
                          : isAborted
                            ? 'destructive'
                            : 'primary'
                      }
                    >
                      {tracking.order_status}
                    </Badge>
                    {tracking.payment_status && (
                      <Badge variant="outline">Payment: {tracking.payment_status}</Badge>
                    )}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Stack gap="lg">
                  {!isAborted ? (
                    <div
                      aria-label="Order progress"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: `repeat(${PROGRESS_STEPS.length}, minmax(0, 1fr))`,
                        gap: 6,
                      }}
                    >
                      {PROGRESS_STEPS.map((step, idx) => {
                        const reached = currentStepIdx >= idx;
                        return (
                          <div
                            key={step}
                            style={{
                              textAlign: 'center',
                              fontSize: 11,
                              fontWeight: reached ? 700 : 500,
                              color: reached ? 'var(--foreground)' : 'var(--muted-foreground)',
                            }}
                          >
                            <div
                              style={{
                                height: 6,
                                borderRadius: 999,
                                background: reached ? 'var(--primary)' : 'var(--border)',
                                marginBottom: 6,
                              }}
                            />
                            {step.replace(/_/g, ' ')}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <Alert variant="destructive">
                      This order was {tracking.order_status.toLowerCase()}. Please contact the
                      restaurant if you need assistance.
                    </Alert>
                  )}

                  <div style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
                    Channel: <strong>{tracking.order_type.replace(/_/g, ' ')}</strong>
                    {tracking.customer_name ? ` · For: ${tracking.customer_name}` : ''} · Placed:{' '}
                    {new Date(tracking.submitted_at).toLocaleString()}
                  </div>

                  {tracking.customer_notes && (
                    <div
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        fontSize: 13,
                      }}
                    >
                      <strong>Order note:</strong> {tracking.customer_notes}
                    </div>
                  )}

                  {tracking.items && tracking.items.length > 0 && (
                    <div>
                      <h2 style={{ fontSize: 15, margin: '0 0 8px' }}>Order Receipt</h2>
                      <Stack gap="xs">
                        {tracking.items.map((item) => (
                          <div
                            key={item.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '8px 12px',
                              border: '1px solid var(--border)',
                              borderRadius: 8,
                              fontSize: 14,
                            }}
                          >
                            <div>
                              <strong>
                                {item.quantity} × {item.product_name}
                              </strong>
                              {item.customizations.length > 0 && (
                                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                  {item.customizations
                                    .map((c) => `${c.quantity}× ${c.option_name}`)
                                    .join(', ')}
                                </div>
                              )}
                              {item.notes && (
                                <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                  Note: {item.notes}
                                </div>
                              )}
                            </div>
                            <span>
                              {tracking.currency_code} {(item.line_subtotal_minor / 100).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </Stack>
                      <div
                        style={{
                          display: 'grid',
                          gap: 4,
                          marginTop: 12,
                          paddingTop: 10,
                          borderTop: '1px solid var(--border)',
                          fontSize: 14,
                        }}
                      >
                        {typeof tracking.subtotal_minor === 'number' && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Subtotal</span>
                            <span>
                              {tracking.currency_code} {(tracking.subtotal_minor / 100).toFixed(2)}
                            </span>
                          </div>
                        )}
                        {typeof tracking.discount_minor === 'number' &&
                          tracking.discount_minor > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Discount</span>
                              <span>
                                -{tracking.currency_code}{' '}
                                {(tracking.discount_minor / 100).toFixed(2)}
                              </span>
                            </div>
                          )}
                        {typeof tracking.tax_minor === 'number' && tracking.tax_minor > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>Tax</span>
                            <span>
                              {tracking.currency_code} {(tracking.tax_minor / 100).toFixed(2)}
                            </span>
                          </div>
                        )}
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 700,
                            fontSize: 15,
                            marginTop: 4,
                          }}
                        >
                          <span>Total</span>
                          <span>
                            {tracking.currency_code} {(tracking.grand_total_minor / 100).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <h2 style={{ fontSize: 15, margin: '0 0 8px' }}>Status Timeline</h2>
                    <Stack gap="xs">
                      {tracking.timeline.map((step, idx) => (
                        <div
                          key={`${step.status}-${idx}`}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            padding: '8px 12px',
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            fontSize: 14,
                          }}
                        >
                          <strong>{step.status}</strong>
                          <span style={{ color: 'var(--muted-foreground)' }}>
                            {new Date(step.occurred_at).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </Stack>
                  </div>

                  <div className="no-print" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(window.location.href);
                          setCopied(true);
                          setTimeout(() => setCopied(false), 2000);
                        } catch {
                          setCopied(false);
                        }
                      }}
                    >
                      {copied ? 'Link Copied' : 'Copy Tracking Link'}
                    </Button>
                    <Link href="/restaurants">
                      <Button variant="outline">Back to Restaurants</Button>
                    </Link>
                    <Link href="/account">
                      <Button variant="secondary">Claim Order in Account</Button>
                    </Link>
                  </div>
                </Stack>
              </CardContent>
            </Card>
          )}
        </Stack>
      </Container>
    </PublicLayout>
  );
}
