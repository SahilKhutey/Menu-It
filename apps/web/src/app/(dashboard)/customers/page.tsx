'use client';

import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Input } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import {
  customerExperienceApi,
  type LoyaltyProgramDTO,
  type MerchantCustomerSummary,
  type MerchantReviewDTO,
  type PromotionDTO,
  type SupportTicketDTO,
} from '@/lib/api/customer-experience';

type TabKey = 'directory' | 'reviews' | 'loyalty' | 'promotions' | 'support';

export default function CustomersModulePage() {
  const { selectedRestaurantId, availableRestaurants, activeOrganization } =
    useActiveOrganization();
  const auth = useOptionalAuth();
  const authStatus = auth?.status;
  const authToken = auth?.accessToken;
  const hasAuthProvider = Boolean(auth);
  const restaurantId = selectedRestaurantId ?? availableRestaurants[0]?.id;
  const organizationId = activeOrganization?.id ?? '';
  const [tab, setTab] = useState<TabKey>('directory');
  const [customers, setCustomers] = useState<MerchantCustomerSummary[]>([]);
  const [reviews, setReviews] = useState<MerchantReviewDTO[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltyProgramDTO | null>(null);
  const [promotions, setPromotions] = useState<PromotionDTO[]>([]);
  const [tickets, setTickets] = useState<SupportTicketDTO[]>([]);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoTitle, setPromoTitle] = useState('');
  const [promoValue, setPromoValue] = useState('1000');
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId || !organizationId) return;
    if (hasAuthProvider && (authStatus === 'loading' || !authToken)) return;
    let mounted = true;
    Promise.allSettled([
      customerExperienceApi.listMerchantCustomers(restaurantId),
      customerExperienceApi.listMerchantReviews(restaurantId),
      customerExperienceApi.getLoyaltyProgram(restaurantId),
      customerExperienceApi.listPromotions(restaurantId),
      customerExperienceApi.listMerchantTickets(restaurantId),
      customerExperienceApi.getEngagementSummary(restaurantId),
    ]).then(([c, r, l, p, t, s]) => {
      if (!mounted) return;
      if (c.status === 'fulfilled') setCustomers(c.value);
      if (r.status === 'fulfilled') setReviews(r.value);
      if (l.status === 'fulfilled') setLoyalty(l.value);
      if (p.status === 'fulfilled') setPromotions(p.value);
      if (t.status === 'fulfilled') setTickets(t.value);
      if (s.status === 'fulfilled') setSummary(s.value);
    });
    return () => {
      mounted = false;
    };
  }, [restaurantId, organizationId, hasAuthProvider, authStatus, authToken]);

  if (!restaurantId) {
    return (
      <PageContainer
        title="Customers & Engagement"
        description="Manage customer profiles, reviews, loyalty, promotions, and support."
      >
        <EmptyState
          title="Select a restaurant"
          description="Choose an active restaurant in the workspace switcher to view customer engagement."
        />
      </PageContainer>
    );
  }

  async function handleCreatePromo() {
    if (!restaurantId || !promoCode.trim() || !promoTitle.trim()) return;
    setActionError(null);
    try {
      const created = await customerExperienceApi.createPromotion(restaurantId, {
        code: promoCode.trim().toUpperCase(),
        title: promoTitle.trim(),
        discount_type: 'PERCENTAGE',
        discount_value: Number(promoValue) || 1000,
      });
      setPromotions((prev) => [created, ...prev]);
      setPromoCode('');
      setPromoTitle('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create promotion.');
    }
  }

  return (
    <PageContainer
      title="Customers & Engagement"
      description="Customer directory, verified reviews, loyalty rewards, coupon campaigns, and support."
    >
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Unique Customers</div>
          <div className="mt-1 text-2xl font-semibold">
            {String(summary?.unique_customers ?? customers.length)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Average Rating</div>
          <div className="mt-1 text-2xl font-semibold">
            {String(summary?.average_rating ?? '0.00')}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Loyalty Members</div>
          <div className="mt-1 text-2xl font-semibold">{String(summary?.loyalty_members ?? 0)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Open Tickets</div>
          <div className="mt-1 text-2xl font-semibold">
            {String(summary?.open_support_tickets ?? 0)}
          </div>
        </Card>
      </div>

      {actionError && (
        <div className="mt-4">
          <Alert variant="destructive">{actionError}</Alert>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Customer sections">
        {(['directory', 'reviews', 'loyalty', 'promotions', 'support'] as TabKey[]).map((key) => (
          <Button
            key={key}
            role="tab"
            aria-selected={tab === key}
            variant={tab === key ? 'primary' : 'secondary'}
            onClick={() => setTab(key)}
          >
            {key.charAt(0).toUpperCase() + key.slice(1)}
          </Button>
        ))}
      </div>

      <div className="mt-6" role="tabpanel">
        {tab === 'directory' && (
          <Card className="p-4">
            {customers.length === 0 ? (
              <EmptyState
                title="No registered customers yet"
                description="Customers who place orders while signed in will appear here."
              />
            ) : (
              <div className="divide-y">
                {customers.map((c) => (
                  <div key={c.user_id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-medium">{c.display_name}</div>
                      <div className="text-xs text-slate-500">{c.email ?? c.user_id}</div>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span>{c.order_count} orders</span>
                      <Badge>{c.loyalty_tier}</Badge>
                      <span>{c.loyalty_points} pts</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'reviews' && (
          <Card className="p-4">
            {reviews.length === 0 ? (
              <EmptyState title="No reviews yet" description="Customer reviews will appear here." />
            ) : (
              <div className="space-y-4">
                {reviews.map((r) => (
                  <div key={r.id} className="rounded border p-3">
                    <div className="flex items-center justify-between">
                      <div className="font-medium">
                        {r.rating}/5 {r.title ? `— ${r.title}` : ''}
                      </div>
                      <Badge>{r.moderation_status}</Badge>
                    </div>
                    {r.comment && <p className="mt-1 text-sm text-slate-600">{r.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === 'loyalty' && (
          <Card className="p-4">
            <h2 className="text-base font-semibold">{loyalty?.name ?? 'Rewards Club'}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Status: {loyalty?.is_active ? 'Active' : 'Inactive'} · Min redeem:{' '}
              {loyalty?.min_redeem_points ?? 50} pts
            </p>
          </Card>
        )}

        {tab === 'promotions' && (
          <Card className="space-y-4 p-4">
            <div className="flex flex-wrap items-end gap-2">
              <Input
                label="Coupon code"
                placeholder="Code (e.g. WELCOME10)"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
              />
              <Input
                label="Campaign title"
                placeholder="Campaign title"
                value={promoTitle}
                onChange={(e) => setPromoTitle(e.target.value)}
              />
              <Input
                label="Discount (basis points)"
                placeholder="Bps (1000 = 10%)"
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
              />
              <Button onClick={handleCreatePromo}>Create Coupon</Button>
            </div>
            <div className="divide-y">
              {promotions.map((p) => (
                <div key={p.id} className="flex items-center justify-between py-2">
                  <div>
                    <span className="font-mono font-semibold">{p.code}</span> — {p.title}
                  </div>
                  <Badge>{p.is_active ? 'ACTIVE' : 'INACTIVE'}</Badge>
                </div>
              ))}
            </div>
          </Card>
        )}

        {tab === 'support' && (
          <Card className="p-4">
            {tickets.length === 0 ? (
              <EmptyState
                title="No support tickets"
                description="Customer support tickets will appear here."
              />
            ) : (
              <div className="divide-y">
                {tickets.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-medium">
                        {t.ticket_number}: {t.subject}
                      </div>
                      <div className="text-xs text-slate-500">
                        {t.category} · {t.priority}
                      </div>
                    </div>
                    <Badge>{t.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </PageContainer>
  );
}
