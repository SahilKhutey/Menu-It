'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
  LiveRegion,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  kitchenApi,
  type KitchenDashboardDTO,
  type KitchenStationDTO,
  type KitchenTicketDTO,
} from '@/services/kitchen-api';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function handoffChannel(
  type: KitchenTicketDTO['fulfillment_type'],
): 'serve' | 'pickup' | 'dispatch' {
  if (type === 'DINE_IN') return 'serve';
  if (type === 'DELIVERY') return 'dispatch';
  return 'pickup';
}

export default function KitchenDisplayPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches } = useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [stationId, setStationId] = useState('');
  const [stations, setStations] = useState<KitchenStationDTO[]>([]);
  const [dashboard, setDashboard] = useState<KitchenDashboardDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [hideHandedOver, setHideHandedOver] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const seenTicketIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    seenTicketIdsRef.current = null;
    setDashboard(null);
    setStations([]);
    setStationId('');
  }, [branchId]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(tick);
  }, []);

  const playChime = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch {
      // Ignore audio autoplay blocks
    }
  }, []);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadDashboard = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setError(null);
    try {
      const [dashRes, stRes] = await Promise.all([
        kitchenApi.getDashboard(
          accessToken,
          activeOrganization.id,
          branchId,
          stationId || undefined,
        ),
        kitchenApi.listStations(accessToken, activeOrganization.id, branchId),
      ]);
      const nextDash = dashRes.data;
      const nextTickets = nextDash?.tickets ?? [];
      const currentIds = new Set(nextTickets.map((t) => t.id));
      if (seenTicketIdsRef.current !== null) {
        const fresh = nextTickets.filter((t) => !seenTicketIdsRef.current?.has(t.id));
        if (fresh.length > 0) {
          notify({
            title:
              fresh.length === 1
                ? `New ticket ${fresh[0].ticket_number}`
                : `${fresh.length} new kitchen tickets`,
            description: `${fresh[0].fulfillment_type.replace(/_/g, ' ')} · ${fresh[0].items.length} item(s)`,
            variant: 'info',
          });
          setAnnouncement(`New kitchen ticket ${fresh[0].ticket_number} received.`);
          if (soundEnabled) playChime();
        }
      }
      seenTicketIdsRef.current = currentIds;
      setDashboard(nextDash);
      setStations(stRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load kitchen display.');
    }
  }, [accessToken, activeOrganization, branchId, stationId, notify, soundEnabled, playChime]);

  const runKitchenAction = useCallback(
    async (action: () => Promise<void>, successAnnouncement: string) => {
      setError(null);
      try {
        await action();
        setAnnouncement(successAnnouncement);
        await loadDashboard();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to update kitchen ticket.');
      }
    },
    [loadDashboard],
  );

  useEffect(() => {
    void loadDashboard();
    const timer = setInterval(() => void loadDashboard(), 5000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  function printKitchenTicket(ticket: KitchenTicketDTO) {
    const win = window.open('', '_blank', 'width=380,height=560');
    if (!win) {
      notify({
        title: 'Pop-up blocked',
        description: 'Allow pop-ups to print kitchen tickets.',
        variant: 'error',
      });
      return;
    }
    const itemsHtml = ticket.items
      .map((item) => {
        const mods = (item.modifiers ?? [])
          .map((m) =>
            m.quantity > 1 ? `${m.quantity}x ${escapeHtml(m.name)}` : escapeHtml(m.name),
          )
          .join(', ');
        return `<li style="margin-bottom:8px">
          <strong style="font-size:15px">${item.quantity}x ${escapeHtml(item.product_name)}</strong>
          ${mods ? `<div style="font-size:12px">${mods}</div>` : ''}
          ${item.special_instructions ? `<div style="font-size:12px;font-weight:700;color:#b91c1c">NOTE: ${escapeHtml(item.special_instructions)}</div>` : ''}
        </li>`;
      })
      .join('');
    win.document
      .write(`<!doctype html><html><head><title>KOT ${escapeHtml(ticket.ticket_number)}</title></head>
      <body style="font-family:monospace;padding:16px;color:#111;max-width:320px">
        <h2 style="margin:0 0 4px">KOT ${escapeHtml(ticket.ticket_number)}</h2>
        <div style="font-size:12px;margin-bottom:6px">${escapeHtml(ticket.fulfillment_type)} · ${escapeHtml(ticket.priority.toUpperCase())}</div>
        <div style="font-size:11px;margin-bottom:8px">Queued: ${escapeHtml(new Date(ticket.queued_at).toLocaleTimeString())}</div>
        <hr/>
        <ul style="padding-left:18px;margin:8px 0">${itemsHtml}</ul>
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  const visibleTickets = (dashboard?.tickets ?? []).filter((t) =>
    hideHandedOver ? t.status !== 'handed_over' : true,
  );

  return (
    <PageContainer
      title="Kitchen Display (KDS)"
      description="Track incoming tickets, item preparation across stations, priority escalation, and fulfillment handoff."
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/kitchen">sign in</Link> to view the kitchen display
            system.
          </Alert>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {availableBranches.length > 0 && (
              <div style={{ minWidth: 220 }}>
                <Select
                  label="Branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  options={availableBranches.map((b) => ({ value: b.id, label: b.name }))}
                />
              </div>
            )}
            <div style={{ minWidth: 200 }}>
              <Select
                label="Station Filter"
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                options={[
                  { value: '', label: 'All Stations' },
                  ...stations.map((s) => ({ value: s.id, label: s.name })),
                ]}
              />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <Checkbox
              label="Hide handed over"
              checked={hideHandedOver}
              onChange={(e) => setHideHandedOver(e.target.checked)}
            />
            <Badge variant="success" data-testid="kitchen-live-badge">
              Live · 5s
            </Badge>
            <Button
              variant="outline"
              aria-pressed={soundEnabled}
              onClick={() => {
                const next = !soundEnabled;
                setSoundEnabled(next);
                if (next) playChime();
              }}
            >
              {soundEnabled ? 'Sound: On' : 'Sound: Off'}
            </Button>
            <Link href="/orders">
              <Button variant="outline">Order Board</Button>
            </Link>
            <Link href="/kitchen/stations">
              <Button variant="outline">Manage Stations</Button>
            </Link>
            <Button variant="outline" onClick={() => void loadDashboard()}>
              Refresh
            </Button>
          </div>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        {dashboard && (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {['queued', 'acknowledged', 'in_progress', 'ready', 'handed_over'].map((st) => (
              <Badge key={st} variant={st === 'ready' ? 'success' : 'outline'}>
                {st.toUpperCase()}: {dashboard.counts[st] ?? 0}
              </Badge>
            ))}
          </div>
        )}

        {!dashboard || visibleTickets.length === 0 ? (
          <EmptyState
            title="Kitchen queue is clear"
            description="Accepted orders will appear here automatically for preparation."
          />
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: 14,
            }}
          >
            {visibleTickets.map((ticket) => (
              <Card key={ticket.id}>
                <CardHeader>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CardTitle style={{ fontSize: '1.05rem' }}>{ticket.ticket_number}</CardTitle>
                      <Badge variant="outline">{ticket.fulfillment_type}</Badge>
                      <Badge variant={ticket.priority === 'urgent' ? 'destructive' : 'outline'}>
                        {ticket.priority.toUpperCase()}
                      </Badge>
                    </div>
                    <Badge variant={ticket.status === 'ready' ? 'success' : 'outline'}>
                      {ticket.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <Stack gap="sm">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        fontSize: 12,
                        color: 'var(--muted-foreground)',
                      }}
                    >
                      <span>
                        Queued: {new Date(ticket.queued_at).toLocaleTimeString()}
                        {ticket.estimated_ready_at
                          ? ` · Est Ready: ${new Date(ticket.estimated_ready_at).toLocaleTimeString()}`
                          : ''}
                      </span>
                      {(() => {
                        const waitMin = Math.max(
                          0,
                          Math.floor((nowMs - new Date(ticket.queued_at).getTime()) / 60000),
                        );
                        function printKitchenTicket(ticket: KitchenTicketDTO) {
                          const win = window.open('', '_blank', 'width=380,height=560');
                          if (!win) {
                            notify({
                              title: 'Pop-up blocked',
                              description: 'Allow pop-ups to print kitchen tickets.',
                              variant: 'error',
                            });
                            return;
                          }
                          const itemsHtml = ticket.items
                            .map((item) => {
                              const mods = (item.modifiers ?? [])
                                .map((m) =>
                                  m.quantity > 1
                                    ? `${m.quantity}x ${escapeHtml(m.name)}`
                                    : escapeHtml(m.name),
                                )
                                .join(', ');
                              return `<li style="margin-bottom:8px">
          <strong style="font-size:15px">${item.quantity}x ${escapeHtml(item.product_name)}</strong>
          ${mods ? `<div style="font-size:12px">${mods}</div>` : ''}
          ${item.special_instructions ? `<div style="font-size:12px;font-weight:700;color:#b91c1c">NOTE: ${escapeHtml(item.special_instructions)}</div>` : ''}
        </li>`;
                            })
                            .join('');
                          win.document
                            .write(`<!doctype html><html><head><title>KOT ${escapeHtml(ticket.ticket_number)}</title></head>
      <body style="font-family:monospace;padding:16px;color:#111;max-width:320px">
        <h2 style="margin:0 0 4px">KOT ${escapeHtml(ticket.ticket_number)}</h2>
        <div style="font-size:12px;margin-bottom:6px">${escapeHtml(ticket.fulfillment_type)} · ${escapeHtml(ticket.priority.toUpperCase())}</div>
        <div style="font-size:11px;margin-bottom:8px">Queued: ${escapeHtml(new Date(ticket.queued_at).toLocaleTimeString())}</div>
        <hr/>
        <ul style="padding-left:18px;margin:8px 0">${itemsHtml}</ul>
      </body></html>`);
                          win.document.close();
                          win.focus();
                          win.print();
                        }

                        const visibleTickets = (dashboard?.tickets ?? []).filter((t) =>
                          hideHandedOver ? t.status !== 'handed_over' : true,
                        );

                        return (
                          <Badge
                            variant={
                              waitMin >= 20 ? 'destructive' : waitMin >= 10 ? 'primary' : 'outline'
                            }
                          >
                            {waitMin}m waiting
                          </Badge>
                        );
                      })()}
                    </div>

                    <Stack gap="xs">
                      {ticket.items.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: 8,
                            border: '1px solid var(--border)',
                            borderRadius: 8,
                            gap: 8,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 600 }}>
                              {item.quantity} × {item.product_name}
                            </div>
                            {item.modifiers && item.modifiers.length > 0 && (
                              <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                                {item.modifiers
                                  .map((m) =>
                                    m.quantity > 1 ? `${m.quantity}× ${m.name}` : m.name,
                                  )
                                  .join(', ')}
                              </div>
                            )}
                            {item.special_instructions && (
                              <div style={{ fontSize: 12, color: '#dc2626', fontWeight: 600 }}>
                                Note: {item.special_instructions}
                              </div>
                            )}
                          </div>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                            <Badge variant={item.status === 'ready' ? 'success' : 'outline'}>
                              {item.status}
                            </Badge>
                            {item.status === 'queued' && (
                              <Button
                                variant="outline"
                                aria-label={`Start ${item.product_name} on ticket ${ticket.ticket_number}`}
                                onClick={() => {
                                  if (!accessToken || !activeOrganization) return;
                                  void runKitchenAction(
                                    () =>
                                      kitchenApi
                                        .itemAction(
                                          accessToken,
                                          activeOrganization.id,
                                          item.id,
                                          'start',
                                          item.version,
                                        )
                                        .then(() => undefined),
                                    `Started ${item.product_name} on ticket ${ticket.ticket_number}.`,
                                  );
                                }}
                              >
                                Start
                              </Button>
                            )}
                            {item.status === 'preparing' && (
                              <Button
                                aria-label={`Mark ${item.product_name} ready on ticket ${ticket.ticket_number}`}
                                onClick={() => {
                                  if (!accessToken || !activeOrganization) return;
                                  void runKitchenAction(
                                    () =>
                                      kitchenApi
                                        .itemAction(
                                          accessToken,
                                          activeOrganization.id,
                                          item.id,
                                          'ready',
                                          item.version,
                                        )
                                        .then(() => undefined),
                                    `Marked ${item.product_name} ready on ticket ${ticket.ticket_number}.`,
                                  );
                                }}
                              >
                                Ready
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </Stack>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                      <Button
                        variant="outline"
                        aria-label={`Print KOT for ticket ${ticket.ticket_number}`}
                        onClick={() => printKitchenTicket(ticket)}
                      >
                        Print KOT
                      </Button>
                      {ticket.status === 'queued' && (
                        <Button
                          variant="outline"
                          aria-label={`Acknowledge ticket ${ticket.ticket_number}`}
                          onClick={() => {
                            if (!accessToken || !activeOrganization) return;
                            void runKitchenAction(
                              () =>
                                kitchenApi
                                  .ticketAction(
                                    accessToken,
                                    activeOrganization.id,
                                    ticket.id,
                                    'acknowledge',
                                    ticket.version,
                                  )
                                  .then(() => undefined),
                              `Ticket ${ticket.ticket_number} acknowledged.`,
                            );
                          }}
                        >
                          Acknowledge
                        </Button>
                      )}
                      {ticket.status === 'acknowledged' && (
                        <Button
                          aria-label={`Start ticket ${ticket.ticket_number}`}
                          onClick={() => {
                            if (!accessToken || !activeOrganization) return;
                            void runKitchenAction(
                              () =>
                                kitchenApi
                                  .ticketAction(
                                    accessToken,
                                    activeOrganization.id,
                                    ticket.id,
                                    'start',
                                    ticket.version,
                                  )
                                  .then(() => undefined),
                              `Ticket ${ticket.ticket_number} preparation started.`,
                            );
                          }}
                        >
                          Start Ticket
                        </Button>
                      )}
                      {ticket.priority !== 'urgent' && ticket.status !== 'handed_over' && (
                        <Button
                          variant="outline"
                          aria-label={`Escalate ticket ${ticket.ticket_number} to urgent`}
                          onClick={() => {
                            if (!accessToken || !activeOrganization) return;
                            void runKitchenAction(async () => {
                              await kitchenApi.setPriority(
                                accessToken,
                                activeOrganization.id,
                                ticket.id,
                                'urgent',
                              );
                              notify({ title: 'Ticket escalated to URGENT', variant: 'info' });
                            }, `Ticket ${ticket.ticket_number} escalated to urgent.`);
                          }}
                        >
                          Escalate
                        </Button>
                      )}
                      {ticket.status === 'ready' && (
                        <Button
                          aria-label={`Complete ${handoffChannel(ticket.fulfillment_type)} for ticket ${ticket.ticket_number}`}
                          onClick={() => {
                            if (!accessToken || !activeOrganization) return;
                            const ch = handoffChannel(ticket.fulfillment_type);
                            void runKitchenAction(async () => {
                              await kitchenApi.handoffOrder(
                                accessToken,
                                activeOrganization.id,
                                ticket.order_id,
                                ch,
                              );
                              notify({ title: `Order ${ch} handoff complete`, variant: 'success' });
                            }, `Ticket ${ticket.ticket_number} handed over.`);
                          }}
                        >
                          Complete {handoffChannel(ticket.fulfillment_type)}
                        </Button>
                      )}
                    </div>
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        <LiveRegion message={announcement} />
      </Stack>
    </PageContainer>
  );
}
