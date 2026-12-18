'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Dialog,
  DialogFooter,
  EmptyState,
  Input,
  Select,
  Stack,
  Textarea,
} from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';
import { useOptionalAuth } from '@/hooks/useAuth';
import {
  customerExperienceApi,
  type CustomerProfileDTO,
  type SupportTicketDTO,
  type SupportTicketMessageDTO,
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
  const [reviews, setReviews] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<SupportTicketDTO[]>([]);
  const [claimToken, setClaimToken] = useState('');
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [reviewOrder, setReviewOrder] = useState<{
    orderId: string;
    orderNumber: string;
    restaurantId: string;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState('5');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [ticketDialogOpen, setTicketDialogOpen] = useState(false);
  const [ticketRestaurantId, setTicketRestaurantId] = useState('');
  const [ticketCategory, setTicketCategory] = useState('ORDER_ISSUE');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [activeTicket, setActiveTicket] = useState<SupportTicketDTO | null>(null);
  const [ticketMessages, setTicketMessages] = useState<SupportTicketMessageDTO[]>([]);
  const [loadingTicketMsgs, setLoadingTicketMsgs] = useState(false);
  const [ticketReply, setTicketReply] = useState('');
  const [sendingTicketReply, setSendingTicketReply] = useState(false);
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
      customerExperienceApi.listMyReviews(),
      customerExperienceApi.listMyTickets(),
    ]).then(([p, o, l, r, t]) => {
      if (p.status === 'fulfilled') setProfile(p.value);
      if (o.status === 'fulfilled') {
        setOrders(o.value);
        if (o.value.length > 0 && o.value[0].restaurant_id) {
          setTicketRestaurantId(String(o.value[0].restaurant_id));
        }
      }
      if (l.status === 'fulfilled') setLoyalty(l.value);
      if (r.status === 'fulfilled') setReviews(r.value);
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

  async function handleOpenTicket(ticket: SupportTicketDTO) {
    setActiveTicket(ticket);
    setTicketMessages([]);
    setTicketReply('');
    setLoadingTicketMsgs(true);
    try {
      const msgs = await customerExperienceApi.listMyTicketMessages(ticket.id);
      setTicketMessages(msgs);
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Unable to load conversation.',
        variant: 'destructive',
      });
    } finally {
      setLoadingTicketMsgs(false);
    }
  }

  async function handleSendTicketReply() {
    if (!activeTicket || !ticketReply.trim() || sendingTicketReply) return;
    setSendingTicketReply(true);
    try {
      const created = await customerExperienceApi.postMyTicketMessage(
        activeTicket.id,
        ticketReply.trim(),
      );
      setTicketMessages((prev) => [...prev, created]);
      setTicketReply('');
      setStatusMessage({ text: 'Reply sent to restaurant.', variant: 'success' });
    } catch (err) {
      setStatusMessage({
        text: err instanceof Error ? err.message : 'Unable to send reply.',
        variant: 'destructive',
      });
    } finally {
      setSendingTicketReply(false);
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
                    async function handleOpenTicket(ticket: SupportTicketDTO) {
                      setActiveTicket(ticket);
                      setTicketMessages([]);
                      setTicketReply('');
                      setLoadingTicketMsgs(true);
                      try {
                        const msgs = await customerExperienceApi.listMyTicketMessages(ticket.id);
                        setTicketMessages(msgs);
                      } catch (err) {
                        setStatusMessage({
                          text: err instanceof Error ? err.message : 'Unable to load conversation.',
                          variant: 'destructive',
                        });
                      } finally {
                        setLoadingTicketMsgs(false);
                      }
                    }

                    async function handleSendTicketReply() {
                      if (!activeTicket || !ticketReply.trim() || sendingTicketReply) return;
                      setSendingTicketReply(true);
                      try {
                        const created = await customerExperienceApi.postMyTicketMessage(
                          activeTicket.id,
                          ticketReply.trim(),
                        );
                        setTicketMessages((prev) => [...prev, created]);
                        setTicketReply('');
                        setStatusMessage({ text: 'Reply sent to restaurant.', variant: 'success' });
                      } catch (err) {
                        setStatusMessage({
                          text: err instanceof Error ? err.message : 'Unable to send reply.',
                          variant: 'destructive',
                        });
                      } finally {
                        setSendingTicketReply(false);
                      }
                    }

                    return (
                      <div key={id} style={rowStyle}>
                        <div>
                          <div style={{ fontWeight: 600 }}>{String(o.order_number)}</div>
                          <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                            {String(o.order_type)} · {String(o.order_status)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          {Boolean(o.restaurant_id) && (
                            <Button
                              variant="outline"
                              onClick={() => {
                                setReviewOrder({
                                  orderId: id,
                                  orderNumber: String(o.order_number),
                                  restaurantId: String(o.restaurant_id),
                                });
                                setReviewRating('5');
                                setReviewTitle('');
                                setReviewComment('');
                              }}
                            >
                              Write Review
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            loading={reorderingId === id}
                            onClick={() => void handleReorder(id)}
                          >
                            Order Again
                          </Button>
                        </div>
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
              <h2 style={{ margin: 0, fontSize: '1.125rem' }}>My Reviews</h2>
              {reviews.length === 0 ? (
                <p style={{ margin: 0, fontSize: 14, color: 'var(--muted-foreground)' }}>
                  Share feedback on any order above to help restaurants improve.
                </p>
              ) : (
                <Stack gap="sm">
                  {reviews.map((rev) => (
                    <div key={String(rev.id)} style={rowStyle}>
                      <div>
                        <div style={{ fontWeight: 600 }}>
                          {'★'.repeat(Math.max(1, Math.min(5, Number(rev.rating) || 5)))}
                          {rev.title ? ` — ${String(rev.title)}` : ''}
                        </div>
                        {Boolean(rev.comment) && (
                          <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                            {String(rev.comment)}
                          </div>
                        )}
                        {Boolean(rev.staff_reply) && (
                          <div style={{ fontSize: 12, marginTop: 4 }}>
                            <strong>Reply:</strong> {String(rev.staff_reply)}
                          </div>
                        )}
                      </div>
                      <Badge variant="outline">{String(rev.moderation_status ?? 'PENDING')}</Badge>
                    </div>
                  ))}
                </Stack>
              )}
            </Stack>
          </Card>

          <Card style={{ padding: 20 }}>
            <Stack gap="md">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <h2 style={{ margin: 0, fontSize: '1.125rem' }}>Support Tickets</h2>
                <Button
                  variant="outline"
                  disabled={isUnauthenticated || orders.length === 0}
                  onClick={() => setTicketDialogOpen(true)}
                >
                  New Support Request
                </Button>
              </div>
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
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge>{t.status}</Badge>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleOpenTicket(t)}
                        >
                          View Thread
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Stack>
          </Card>
        </Stack>
      </Container>

      <Dialog
        open={Boolean(reviewOrder)}
        onClose={() => setReviewOrder(null)}
        title={reviewOrder ? `Review order ${reviewOrder.orderNumber}` : 'Write Review'}
      >
        <Stack gap="md">
          <Select
            label="Rating"
            value={reviewRating}
            onChange={(e) => setReviewRating(e.target.value)}
            options={[
              { value: '5', label: '5 ★ — Excellent' },
              { value: '4', label: '4 ★ — Great' },
              { value: '3', label: '3 ★ — Good' },
              { value: '2', label: '2 ★ — Fair' },
              { value: '1', label: '1 ★ — Needs Improvement' },
            ]}
          />
          <Input
            label="Headline (optional)"
            value={reviewTitle}
            onChange={(e) => setReviewTitle(e.target.value)}
            placeholder="Fresh and quick service"
          />
          <Textarea
            label="Comment (optional)"
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Share what you liked or what could be better..."
          />
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setReviewOrder(null)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              if (!reviewOrder) return;
              try {
                await customerExperienceApi.submitReview({
                  restaurant_id: reviewOrder.restaurantId,
                  order_id: reviewOrder.orderId,
                  rating: Number(reviewRating) || 5,
                  ...(reviewTitle.trim() ? { title: reviewTitle.trim() } : {}),
                  ...(reviewComment.trim() ? { comment: reviewComment.trim() } : {}),
                });
                setReviewOrder(null);
                setStatusMessage({
                  text: 'Review submitted and published! Thank you for your feedback.',
                  variant: 'success',
                });
                const refreshed = await customerExperienceApi.listMyReviews();
                setReviews(refreshed);
              } catch (err) {
                setStatusMessage({
                  text: err instanceof Error ? err.message : 'Unable to submit review.',
                  variant: 'destructive',
                });
              }
            }}
          >
            Submit Review
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={ticketDialogOpen}
        onClose={() => setTicketDialogOpen(false)}
        title="New Support Request"
      >
        <Stack gap="md">
          <Select
            label="Category"
            value={ticketCategory}
            onChange={(e) => setTicketCategory(e.target.value)}
            options={[
              { value: 'ORDER_ISSUE', label: 'Order Issue' },
              { value: 'PAYMENT', label: 'Payment / Refund' },
              { value: 'GENERAL', label: 'General Question' },
            ]}
          />
          <Input
            label="Subject"
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="Missing item on order"
            required
          />
          <Textarea
            label="Message"
            value={ticketBody}
            onChange={(e) => setTicketBody(e.target.value)}
            placeholder="Describe how the restaurant can help..."
            required
          />
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setTicketDialogOpen(false)}>
            Cancel
          </Button>
          <Button
            disabled={!ticketRestaurantId || !ticketSubject.trim() || !ticketBody.trim()}
            onClick={async () => {
              try {
                await customerExperienceApi.createTicket({
                  restaurant_id: ticketRestaurantId,
                  category: ticketCategory,
                  subject: ticketSubject.trim(),
                  body: ticketBody.trim(),
                });
                setTicketDialogOpen(false);
                setTicketSubject('');
                setTicketBody('');
                setStatusMessage({ text: 'Support request submitted.', variant: 'success' });
                const refreshed = await customerExperienceApi.listMyTickets();
                setTickets(refreshed);
              } catch (err) {
                setStatusMessage({
                  text: err instanceof Error ? err.message : 'Unable to submit support request.',
                  variant: 'destructive',
                });
              }
            }}
          >
            Send Request
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title={
          activeTicket ? `${activeTicket.ticket_number}: ${activeTicket.subject}` : 'Support Thread'
        }
        description={activeTicket ? `${activeTicket.category} · ${activeTicket.status}` : undefined}
      >
        <Stack gap="md">
          <div style={{ maxHeight: 280, overflowY: 'auto', display: 'grid', gap: 10 }}>
            {loadingTicketMsgs ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                Loading messages...
              </p>
            ) : ticketMessages.length === 0 ? (
              <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-foreground)' }}>
                No messages yet.
              </p>
            ) : (
              ticketMessages.map((msg) => (
                <div
                  key={msg.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: 'var(--card)',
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
                    <strong>{msg.sender_role === 'STAFF' ? 'Restaurant' : 'You'}</strong>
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
            label="Follow-up message"
            rows={3}
            value={ticketReply}
            onChange={(e) => setTicketReply(e.target.value)}
            placeholder="Send a message to the restaurant..."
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
            Send Message
          </Button>
        </DialogFooter>
      </Dialog>
    </PublicLayout>
  );
}
