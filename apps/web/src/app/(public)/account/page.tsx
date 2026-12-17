'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Alert, Badge, Button, Card, Container, EmptyState, Input, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import { useOptionalAuth } from '@/hooks/useAuth';
import {
  customerExperienceApi,
  type CustomerProfileDTO,
  type SupportTicketDTO,
} from '@/lib/api/customer-experience';

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '10px 0',
  borderBottom: '1px solid var(--border)',
  flexWrap: 'wrap' as const,
};

export default function CustomerAccountPage() {
  const auth = useOptionalAuth();
  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const hasAuthProvider = Boolean(auth);
  const [profile, setProfile] = useState<CustomerProfileDTO | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loyalty, setLoyalty] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<SupportTicketDTO[]>([]);
  const [claimToken, setClaimToken] = useState('');
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    variant: 'success' | 'destructive';
  } | null>(null);

  const isUnauthenticated = hasAuthProvider && authStatus === 'unauthenticated' && !authToken;

  useEffect(() => {
    if (hasAuthProvider && (authStatus === 'loading' || !authToken)) return;
    Promise.allSettled([
      customerExperienceApi.getProfile(),
      customerExperienceApi.listOrders(),
      customerExperienceApi.getLoyalty(),
      customerExperienceApi.listMyTickets(),
    ]).then(([p, o, l, t]) => {
      if (p.status === 'fulfilled') setProfile(p.value);
      if (o.status === 'fulfilled') setOrders(o.value);
      if (l.status === 'fulfilled') setLoyalty(l.value);
      if (t.status === 'fulfilled') setTickets(t.value);
    });
  }, [hasAuthProvider, authStatus, authToken]);

  async function handleClaimGuestOrder() {
    if (isUnauthenticated || !claimToken.trim()) return;
    try {
      const res = await customerExperienceApi.claimGuestOrder(claimToken.trim());
      setStatusMessage({ text: `Claimed order ${res.order_number}`, variant: 'success' });
      setClaimToken('');
      const refreshed = await customerExperienceApi.listOrders();
      setOrders(refreshed);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Could not claim order with that token.',
        variant: 'destructive',
      });
    }
  }

  async function handleReorder(orderId: string) {
    setReorderingId(orderId);
    setStatusMessage(null);
    try {
      await customerExperienceApi.reorder(orderId);
      setStatusMessage({
        text: 'Items added from your previous order. Return to the restaurant menu to review your cart.',
        variant: 'success',
      });
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Unable to reorder this order.',
        variant: 'destructive',
      });
    } finally {
      setReorderingId(null);
    }
  }

  return (
    <PublicLayout>
      <Container size="md" style={{ padding: '40px 24px' }}>
        <Stack gap="lg">
          <div>
            <h1 style={{ margin: '0 0 6px', fontSize: '1.75rem' }}>My Account &amp; Rewards</h1>
            <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
              {profile
                ? `${profile.display_name} (${profile.email})`
                : 'Customer self-service portal'}
            </p>
          </div>
          {isUnauthenticated && (
            <Alert variant="warning">
              Please <Link href="/login?next=%2Faccount">sign in</Link> to manage your saved orders,
              loyalty balances, and support tickets.
            </Alert>
          )}

          {statusMessage && <Alert variant={statusMessage.variant}>{statusMessage.text}</Alert>}

          <Card style={{ padding: 20 }}>
            <Stack gap="md">
              <h2 style={{ margin: 0, fontSize: '1.125rem' }}>Claim a Guest Order</h2>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 260px' }}>
                  <Input
                    label="Order tracking token"
                    placeholder="Paste order tracking token"
                    value={claimToken}
                    onChange={(e) => setClaimToken(e.target.value)}
                    disabled={isUnauthenticated}
                  />
                </div>
                <Button onClick={handleClaimGuestOrder} disabled={isUnauthenticated}>
                  Claim Order
                </Button>
              </div>
            </Stack>
          </Card>

          <Card style={{ padding: 20 }}>
            <Stack gap="md">
              <h2 style={{ margin: 0, fontSize: '1.125rem' }}>Order History</h2>
              {orders.length === 0 ? (
                <EmptyState
                  title="No orders yet"
                  description="Your completed and active orders appear here."
                />
              ) : (
                <div>
                  {orders.map((o) => {
                    const id = String(o.id);
                    return (
                      <div key={id} style={rowStyle}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{String(o.order_number)}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            {String(o.order_type)} · {String(o.order_status)}
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          loading={reorderingId === id}
                          onClick={() => void handleReorder(id)}
                        >
                          Order Again
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Stack>
          </Card>

          <Card style={{ padding: 20 }}>
            <Stack gap="md">
              <h2 style={{ margin: 0, fontSize: '1.125rem' }}>Loyalty Balances</h2>
              {loyalty.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
                  Earn points on completed orders at participating restaurants.
                </p>
              ) : (
                <Stack gap="xs">
                  {loyalty.map((l) => (
                    <div key={String(l.account_id)} style={rowStyle}>
                      <span>Tier: {String(l.tier_name)}</span>
                      <Badge>{String(l.points_balance)} pts</Badge>
                    </div>
                  ))}
                </Stack>
              )}
            </Stack>
          </Card>

          <Card style={{ padding: 20 }}>
            <Stack gap="md">
              <h2 style={{ margin: 0, fontSize: '1.125rem' }}>Support Tickets</h2>
              {tickets.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
                  No support requests opened.
                </p>
              ) : (
                <div>
                  {tickets.map((t) => (
                    <div key={t.id} style={rowStyle}>
                      <span>
                        {t.ticket_number} — {t.subject}
                      </span>
                      <Badge>{t.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Stack>
          </Card>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
