'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  DialogFooter,
  EmptyState,
  Input,
  Select,
  Stack,
  Textarea,
} from '@menu-it/ui';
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
  type SupportTicketMessageDTO,
} from '@/lib/api/customer-experience';

type TabKey = 'directory' | 'reviews' | 'loyalty' | 'promotions' | 'support';

const kpiGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 16,
};

const rowStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  padding: '12px 0',
  borderBottom: '1px solid var(--border)',
  flexWrap: 'wrap' as const,
};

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
  const [promoType, setPromoType] = useState<'PERCENTAGE' | 'FIXED_MINOR'>('PERCENTAGE');
  const [promoValue, setPromoValue] = useState('10');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [minRedeemInput, setMinRedeemInput] = useState('50');
  const [activeTicket, setActiveTicket] = useState<SupportTicketDTO | null>(null);
  const [ticketMessages, setTicketMessages] = useState<SupportTicketMessageDTO[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [ticketReply, setTicketReply] = useState('');
  const [ticketThreadError, setTicketThreadError] = useState<string | null>(null);
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingTicketReply, setSendingTicketReply] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId || !organizationId) return;
    if (hasAuthProvider && (authStatus === 'loading' || !authToken)) return;
    setCustomers([]);
    setReviews([]);
    setLoyalty(null);
    setPromotions([]);
    setTickets([]);
    setSummary(null);
    setActionError(null);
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
      const failures: string[] = [];
      if (c.status === 'fulfilled') setCustomers(c.value);
      else failures.push('customers');
      if (r.status === 'fulfilled') setReviews(r.value);
      else failures.push('reviews');
      if (l.status === 'fulfilled') {
        setLoyalty(l.value);
        if (l.value?.min_redeem_points != null) {
          setMinRedeemInput(String(l.value.min_redeem_points));
        }
      }
      if (p.status === 'fulfilled') setPromotions(p.value);
      else failures.push('promotions');
      if (t.status === 'fulfilled') setTickets(t.value);
      else failures.push('tickets');
      if (s.status === 'fulfilled') setSummary(s.value);
      if (failures.length > 0) {
        setActionError(`Some customer sections failed to load: ${failures.join(', ')}.`);
      }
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
    setActionSuccess(null);
    const parsed = Number(promoValue);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setActionError('Enter a positive discount value.');
      return;
    }
    const storedValue =
      promoType === 'PERCENTAGE'
        ? Math.min(10000, Math.round(parsed * 100))
        : Math.round(parsed * 100);
    try {
      const created = await customerExperienceApi.createPromotion(restaurantId, {
        code: promoCode.trim().toUpperCase(),
        title: promoTitle.trim(),
        discount_type: promoType,
        discount_value: storedValue,
      });
      setPromotions((prev) => [created, ...prev]);
      setPromoCode('');
      setPromoTitle('');
      setActionSuccess(`Coupon ${created.code} created.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create promotion.');
    }
  }

  async function handleTogglePromo(promo: PromotionDTO) {
    setActionError(null);
    setActionSuccess(null);
    try {
      const nextActive = !promo.is_active;
      await customerExperienceApi.updatePromotion(promo.id, { is_active: nextActive });
      setPromotions((prev) =>
        prev.map((p) => (p.id === promo.id ? { ...p, is_active: nextActive } : p)),
      );
      setActionSuccess(`Coupon ${promo.code} ${nextActive ? 'activated' : 'paused'}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update promotion.');
    }
  }

  async function handleModerateReview(reviewId: string, status: 'PUBLISHED' | 'HIDDEN') {
    if (!restaurantId) return;
    setActionError(null);
    try {
      await customerExperienceApi.moderateReview(reviewId, status);
      setReviews((prev) =>
        prev.map((r) => (r.id === reviewId ? { ...r, moderation_status: status } : r)),
      );
      setActionSuccess(`Review marked ${status}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to moderate review.');
    }
  }

  async function handleReplyReview(reviewId: string) {
    if (!restaurantId) return;
    const text = (replyDrafts[reviewId] ?? '').trim();
    if (!text) return;
    setActionError(null);
    try {
      await customerExperienceApi.replyToReview(reviewId, text);
      setReviews((prev) => prev.map((r) => (r.id === reviewId ? { ...r, staff_reply: text } : r)));
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
      setActionSuccess('Reply posted.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post reply.');
    }
  }

  async function handleUpdateLoyalty(isActive: boolean) {
    if (!restaurantId) return;
    setActionError(null);
    try {
      const updated = await customerExperienceApi.updateLoyaltyProgram(restaurantId, {
        is_active: isActive,
        min_redeem_points: Math.max(1, Number(minRedeemInput) || 50),
      });
      setLoyalty(updated);
      setActionSuccess('Loyalty program updated.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update loyalty program.');
    }
  }

  async function handleUpdateTicket(ticketId: string, status: 'OPEN' | 'RESOLVED') {
    if (!restaurantId) return;
    setActionError(null);
    try {
      await customerExperienceApi.updateTicketStatus(ticketId, status);
      setTickets((prev) => prev.map((t) => (t.id === ticketId ? { ...t, status } : t)));
      if (activeTicket?.id === ticketId) {
        setActiveTicket((prev) => (prev ? { ...prev, status } : prev));
      }
      setActionSuccess(`Ticket marked ${status}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update ticket status.');
    }
  }

  async function handleOpenTicket(ticket: SupportTicketDTO) {
    setActiveTicket(ticket);
    setTicketMessages([]);
    setTicketReply('');
    setTicketThreadError(null);
    setIsInternalNote(false);
    setLoadingMessages(true);
    setActionError(null);
    try {
      const msgs = await customerExperienceApi.listMerchantTicketMessages(ticket.id);
      setTicketMessages(msgs);
    } catch (err) {
      setTicketThreadError(
        err instanceof Error ? err.message : 'Unable to load ticket conversation.',
      );
    } finally {
      setLoadingMessages(false);
    }
  }

  async function handleSendTicketReply() {
    if (!activeTicket || !ticketReply.trim() || sendingTicketReply) return;
    setSendingTicketReply(true);
    setTicketThreadError(null);
    try {
      const created = await customerExperienceApi.postMerchantTicketMessage(
        activeTicket.id,
        ticketReply.trim(),
        isInternalNote,
      );
      setTicketMessages((prev) => [...prev, created]);
      setTicketReply('');
      setActionSuccess(isInternalNote ? 'Internal note added.' : 'Reply sent to customer.');
      setIsInternalNote(false);
    } catch (err) {
      setTicketThreadError(err instanceof Error ? err.message : 'Unable to send ticket reply.');
    } finally {
      setSendingTicketReply(false);
    }
  }

  return (
    <PageContainer
      title="Customers & Engagement"
      description="Customer directory, verified reviews, loyalty rewards, coupon campaigns, and support."
    >
      <Stack gap="lg">
        <div style={kpiGridStyle}>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Unique Customers</div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {String(summary?.unique_customers ?? customers.length)}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Average Rating</div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {String(summary?.average_rating ?? '0.00')}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Loyalty Members</div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {String(summary?.loyalty_members ?? 0)}
            </div>
          </Card>
          <Card style={{ padding: 16 }}>
            <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>Open Tickets</div>
            <div style={{ marginTop: 4, fontSize: '1.5rem', fontWeight: 700 }}>
              {String(summary?.open_support_tickets ?? 0)}
            </div>
          </Card>
        </div>

        {actionError && <Alert variant="destructive">{actionError}</Alert>}
        {actionSuccess && <Alert variant="success">{actionSuccess}</Alert>}

        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}
          role="tablist"
          aria-label="Customer sections"
        >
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

        <div role="tabpanel">
          {tab === 'directory' && (
            <Card style={{ padding: 20 }}>
              {customers.length === 0 ? (
                <EmptyState
                  title="No registered customers yet"
                  description="Customers who place orders while signed in will appear here."
                />
              ) : (
                <div>
                  {customers.map((c) => (
                    <div key={c.user_id} style={rowStyle}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{c.display_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                          {c.email ?? c.user_id}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 14 }}>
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
            <Card style={{ padding: 20 }}>
              {reviews.length === 0 ? (
                <EmptyState
                  title="No reviews yet"
                  description="Customer reviews will appear here."
                />
              ) : (
                <Stack gap="md">
                  {reviews.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        padding: 14,
                      }}
                    >
                      <Stack gap="sm">
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ fontWeight: 600 }}>
                            {r.rating}/5 {r.title ? `— ${r.title}` : ''}
                          </div>
                          <Badge>{r.moderation_status}</Badge>
                        </div>
                        {r.comment && (
                          <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
                            {r.comment}
                          </p>
                        )}
                        {r.staff_reply && (
                          <div
                            style={{
                              padding: '8px 10px',
                              borderRadius: 6,
                              border: '1px solid var(--border)',
                              fontSize: 13,
                            }}
                          >
                            <strong>Your reply:</strong> {r.staff_reply}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleModerateReview(r.id, 'PUBLISHED')}
                          >
                            Publish
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleModerateReview(r.id, 'HIDDEN')}
                          >
                            Hide
                          </Button>
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            gap: 8,
                            alignItems: 'flex-end',
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ flex: '1 1 240px' }}>
                            <Input
                              label="Owner reply"
                              placeholder="Write a public reply"
                              value={replyDrafts[r.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                              }
                            />
                          </div>
                          <Button size="sm" onClick={() => void handleReplyReview(r.id)}>
                            Post Reply
                          </Button>
                        </div>
                      </Stack>
                    </div>
                  ))}
                </Stack>
              )}
            </Card>
          )}

          {tab === 'loyalty' && (
            <Card style={{ padding: 20 }}>
              <Stack gap="md">
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.125rem' }}>
                    {loyalty?.name ?? 'Rewards Club'}
                  </h2>
                  <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--muted-foreground)' }}>
                    Status: {loyalty?.is_active ? 'Active' : 'Inactive'} · Min redeem:{' '}
                    {loyalty?.min_redeem_points ?? 50} pts
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ width: 200 }}>
                    <Input
                      label="Min redeem points"
                      type="number"
                      value={minRedeemInput}
                      onChange={(e) => setMinRedeemInput(e.target.value)}
                    />
                  </div>
                  <Button onClick={() => void handleUpdateLoyalty(true)}>Save &amp; Enable</Button>
                  {loyalty?.is_active && (
                    <Button variant="outline" onClick={() => void handleUpdateLoyalty(false)}>
                      Pause Program
                    </Button>
                  )}
                </div>
              </Stack>
            </Card>
          )}

          {tab === 'promotions' && (
            <Card style={{ padding: 20 }}>
              <Stack gap="md">
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <Input
                    label="Coupon code"
                    placeholder="WELCOME10"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                  />
                  <Input
                    label="Campaign title"
                    placeholder="Campaign title"
                    value={promoTitle}
                    onChange={(e) => setPromoTitle(e.target.value)}
                  />
                  <Select
                    label="Discount type"
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as 'PERCENTAGE' | 'FIXED_MINOR')}
                    options={[
                      { value: 'PERCENTAGE', label: 'Percentage (%)' },
                      { value: 'FIXED_MINOR', label: 'Flat amount' },
                    ]}
                  />
                  <Input
                    label={promoType === 'PERCENTAGE' ? 'Discount (%)' : 'Discount amount'}
                    type="number"
                    min="0.01"
                    step={promoType === 'PERCENTAGE' ? '0.5' : '1'}
                    placeholder={promoType === 'PERCENTAGE' ? '10' : '50'}
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                  />
                  <Button onClick={() => void handleCreatePromo()}>Create Coupon</Button>
                </div>
                <div>
                  {promotions.length === 0 ? (
                    <EmptyState
                      title="No coupon campaigns yet"
                      description="Create a percentage or flat-amount coupon above to attract repeat diners."
                    />
                  ) : (
                    promotions.map((p) => (
                      <div key={p.id} style={rowStyle}>
                        <div>
                          <strong>{p.code}</strong> — {p.title}{' '}
                          <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            (
                            {p.discount_type === 'PERCENTAGE'
                              ? `${p.discount_value / 100}% off`
                              : `${(p.discount_value / 100).toFixed(2)} off`}
                            {` · ${p.current_uses} uses`}
                            {p.max_total_uses ? ` / ${p.max_total_uses}` : ''})
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Badge variant={p.is_active ? 'success' : 'outline'}>
                            {p.is_active ? 'ACTIVE' : 'PAUSED'}
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleTogglePromo(p)}
                          >
                            {p.is_active ? 'Pause' : 'Activate'}
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </Stack>
            </Card>
          )}

          {tab === 'support' && (
            <Card style={{ padding: 20 }}>
              {tickets.length === 0 ? (
                <EmptyState
                  title="No support tickets"
                  description="Customer support tickets will appear here."
                />
              ) : (
                <div>
                  {tickets.map((t) => (
                    <div key={t.id} style={rowStyle}>
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {t.ticket_number}: {t.subject}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                          {t.category} · {t.priority}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge>{t.status}</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleOpenTicket(t)}
                        >
                          View &amp; Reply
                        </Button>
                        {t.status !== 'RESOLVED' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleUpdateTicket(t.id, 'RESOLVED')}
                          >
                            Resolve
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleUpdateTicket(t.id, 'OPEN')}
                          >
                            Reopen
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
        </div>
      </Stack>

      <Dialog
        open={Boolean(activeTicket)}
        onClose={() => {
          setTicketThreadError(null);
          setActiveTicket(null);
        }}
        title={
          activeTicket ? `${activeTicket.ticket_number}: ${activeTicket.subject}` : 'Support Ticket'
        }
        description={
          activeTicket
            ? `${activeTicket.category} · ${activeTicket.priority} · ${activeTicket.status}`
            : undefined
        }
      >
        <Stack gap="md">
          {ticketThreadError && <Alert variant="destructive">{ticketThreadError}</Alert>}
          <div style={{ maxHeight: 300, overflowY: 'auto', display: 'grid', gap: 10 }}>
            {loadingMessages ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                Loading conversation...
              </p>
            ) : ticketMessages.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                No messages recorded on this ticket yet.
              </p>
            ) : (
              ticketMessages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: msg.is_internal_note ? 'var(--muted)' : 'var(--card)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 8,
                      fontSize: 12,
                      marginBottom: 4,
                    }}
                  >
                    <strong>
                      {msg.is_internal_note
                        ? 'Internal Note (Staff Only)'
                        : msg.sender_role === 'STAFF'
                          ? 'Restaurant Staff'
                          : 'Customer'}
                    </strong>
                    <span style={{ color: 'var(--muted-foreground)' }}>
                      {new Date(msg.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 14, whiteSpace: 'pre-wrap' }}>{msg.body}</p>
                </div>
              ))
            )}
          </div>
          <Textarea
            label={isInternalNote ? 'Internal note' : 'Reply to customer'}
            rows={3}
            value={ticketReply}
            onChange={(e) => setTicketReply(e.target.value)}
            placeholder={
              isInternalNote
                ? 'Add a private note for your team...'
                : 'Write a helpful response to the diner...'
            }
          />
          <Checkbox
            label="Internal staff note (hidden from customer)"
            checked={isInternalNote}
            onChange={(e) => setIsInternalNote(e.target.checked)}
          />
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setActiveTicket(null)}>
            Close
          </Button>
          <Button
            loading={sendingTicketReply}
            disabled={!ticketReply.trim()}
            onClick={() => void handleSendTicketReply()}
          >
            {isInternalNote ? 'Save Note' : 'Send Reply'}
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
