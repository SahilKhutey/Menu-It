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
  const [statusMessage, setStatusMessage] = useState<{
    text: string;
    variant: 'success' | 'destructive';
  } | null>(null);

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
    if (!claimToken.trim()) return;
    try {
      const res = await customerExperienceApi.claimGuestOrder(claimToken.trim());
      setStatusMessage({ text: `Claimed order ${res.order_number}`, variant: 'success' });
      setClaimToken('');
      const refreshed = await customerExperienceApi.listOrders();
      setOrders(refreshed);
    } catch {
      setStatusMessage({
        text: 'Could not claim order with that tracking token.',
        variant: 'destructive',
      });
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
          {auth && auth.status === 'unauthenticated' && !auth.accessToken && (
            <Alert variant="warning">
              Please <Link href="/login">sign in</Link> to manage your saved orders, loyalty
              balances, and support tickets.
            </Alert>
          )}

          {statusMessage && <Alert variant={statusMessage.variant}>{statusMessage.text}</Alert>}

          <Card className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">Claim a Guest Order</h2>
            <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 260px' }}>
                <Input
                  label="Order tracking token"
                  placeholder="Paste order tracking token"
                  value={claimToken}
                  onChange={(e) => setClaimToken(e.target.value)}
                />
              </div>
              <Button onClick={handleClaimGuestOrder}>Claim Order</Button>
            </div>
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">Order History</h2>
            {orders.length === 0 ? (
              <EmptyState
                title="No orders yet"
                description="Your completed and active orders appear here."
              />
            ) : (
              <div className="divide-y">
                {orders.map((o) => (
                  <div key={String(o.id)} className="flex items-center justify-between py-2">
                    <div>
                      <div className="font-medium">{String(o.order_number)}</div>
                      <div className="text-xs text-slate-500">
                        {String(o.order_type)} · {String(o.order_status)}
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={() => customerExperienceApi.reorder(String(o.id))}
                    >
                      Order Again
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">Loyalty Balances</h2>
            {loyalty.length === 0 ? (
              <p className="text-sm text-slate-500">
                Earn points on completed orders at participating restaurants.
              </p>
            ) : (
              <div className="space-y-2">
                {loyalty.map((l) => (
                  <div key={String(l.account_id)} className="flex items-center justify-between">
                    <span>Tier: {String(l.tier_name)}</span>
                    <Badge>{String(l.points_balance)} pts</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="text-lg font-semibold">Support Tickets</h2>
            {tickets.length === 0 ? (
              <p className="text-sm text-slate-500">No support requests opened.</p>
            ) : (
              <div className="divide-y">
                {tickets.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2">
                    <span>
                      {t.ticket_number} — {t.subject}
                    </span>
                    <Badge>{t.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
