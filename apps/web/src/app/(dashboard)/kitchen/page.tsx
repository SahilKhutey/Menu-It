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
      setDashboard(dashRes.data);
      setStations(stRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load kitchen display.');
    }
  }, [accessToken, activeOrganization, branchId, stationId]);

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
    const timer = setInterval(() => void loadDashboard(), 8000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  return (
    <PageContainer
      title="Kitchen Display (KDS)"
      description="Track incoming tickets, item preparation across stations, priority escalation, and fulfillment handoff."
    >
      <Stack gap="lg">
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
          <div style={{ display: 'flex', gap: 8 }}>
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

        {!dashboard || dashboard.tickets.length === 0 ? (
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
            {dashboard.tickets.map((ticket) => (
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
                    <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                      Queued: {new Date(ticket.queued_at).toLocaleTimeString()}
                      {ticket.estimated_ready_at
                        ? ` · Est Ready: ${new Date(ticket.estimated_ready_at).toLocaleTimeString()}`
                        : ''}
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
