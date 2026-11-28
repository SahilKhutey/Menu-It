'use client';

import { useEffect, useState } from 'react';
import { Badge, Button, Card, EmptyState, Input } from '@menu-it/ui';
import {
  customerExperienceApi,
  type CustomerProfileDTO,
  type SupportTicketDTO,
} from '@/lib/api/customer-experience';

export default function CustomerAccountPage() {
  const [profile, setProfile] = useState<CustomerProfileDTO | null>(null);
  const [orders, setOrders] = useState<Array<Record<string, unknown>>>([]);
  const [loyalty, setLoyalty] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<SupportTicketDTO[]>([]);
  const [claimToken, setClaimToken] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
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
  }, []);

  async function handleClaimGuestOrder() {
    if (!claimToken.trim()) return;
    try {
      const res = await customerExperienceApi.claimGuestOrder(claimToken.trim());
      setStatusMessage(`Claimed order ${res.order_number}`);
      setClaimToken('');
      const refreshed = await customerExperienceApi.listOrders();
      setOrders(refreshed);
    } catch {
      setStatusMessage('Could not claim order with that tracking token.');
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">My Account & Rewards</h1>
        <p className="text-sm text-slate-600">
          {profile ? `${profile.display_name} (${profile.email})` : 'Customer self-service portal'}
        </p>
      </div>

      {statusMessage && (
        <Card className="border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {statusMessage}
        </Card>
      )}

      <Card className="space-y-3 p-4">
        <h2 className="text-lg font-semibold">Claim a Guest Order</h2>
        <div className="flex gap-2">
          <Input
            placeholder="Paste order tracking token"
            value={claimToken}
            onChange={(e) => setClaimToken(e.target.value)}
          />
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
    </main>
  );
}
