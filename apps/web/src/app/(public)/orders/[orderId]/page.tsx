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
import { orderingApi, type OrderTrackingDTO } from '@/services/ordering-api';

const TERMINAL_ORDER_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'REJECTED']);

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

  const [tracking, setTracking] = useState<OrderTrackingDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  useEffect(() => {
    void loadTracking();
    const timer = setInterval(() => {
      if (tracking && TERMINAL_ORDER_STATUSES.has(tracking.order_status)) return;
      void loadTracking();
    }, 10000);
    return () => clearInterval(timer);
  }, [loadTracking, tracking]);

  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '40px 20px' }}>
        <Stack gap="lg">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h1 style={{ margin: 0, fontSize: '1.75rem' }}>Order Tracking</h1>
            <Button variant="outline" onClick={() => void loadTracking()}>
              Refresh
            </Button>
          </div>

          {error && <Alert variant="destructive">{error}</Alert>}

          {tracking && (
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
                  <CardTitle>Order {tracking.order_number}</CardTitle>
                  <Badge variant={tracking.order_status === 'COMPLETED' ? 'success' : 'outline'}>
                    {tracking.order_status}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <Stack gap="md">
                  <div style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
                    Channel: <strong>{tracking.order_type}</strong> · Total:{' '}
                    <strong>
                      {tracking.currency_code} {(tracking.grand_total_minor / 100).toFixed(2)}
                    </strong>
                  </div>
                  <div>
                    <h2 style={{ fontSize: 15, marginBottom: 8 }}>Status Timeline</h2>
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
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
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
