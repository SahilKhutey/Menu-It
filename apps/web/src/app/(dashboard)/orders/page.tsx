'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { orderingApi, type OrderDTO } from '@/services/ordering-api';

const NEXT_ACTIONS: Record<
  string,
  Array<{
    action:
      'accept' | 'reject' | 'prepare' | 'ready' | 'serve' | 'dispatch' | 'complete' | 'cancel';
    label: string;
  }>
> = {
  SUBMITTED: [
    { action: 'accept', label: 'Accept' },
    { action: 'reject', label: 'Reject' },
  ],
  ACCEPTED: [
    { action: 'prepare', label: 'Start Preparing' },
    { action: 'cancel', label: 'Cancel' },
  ],
  PREPARING: [{ action: 'ready', label: 'Mark Ready' }],
  READY: [
    { action: 'serve', label: 'Mark Served' },
    { action: 'dispatch', label: 'Dispatch' },
    { action: 'complete', label: 'Complete' },
  ],
  SERVED: [{ action: 'complete', label: 'Complete' }],
  DISPATCHED: [{ action: 'complete', label: 'Complete' }],
};

export default function RestaurantOrdersBoardPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches } = useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadOrders = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setError(null);
    try {
      const res = await orderingApi.listRestaurantOrders(
        accessToken,
        activeOrganization.id,
        branchId,
      );
      setOrders(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restaurant orders.');
    }
  }, [accessToken, activeOrganization, branchId]);

  useEffect(() => {
    void loadOrders();
    const timer = setInterval(() => void loadOrders(), 10000);
    return () => clearInterval(timer);
  }, [loadOrders]);

  const filtered =
    statusFilter === 'ALL' ? orders : orders.filter((o) => o.order_status === statusFilter);

  return (
    <PageContainer
      title="Live Order Board"
      description="Accept incoming dine-in, takeaway, and delivery orders and track kitchen fulfilment."
    >
      <Stack gap="lg">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {availableBranches.length > 0 && (
            <div style={{ minWidth: 240 }}>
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
              label="Status Filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Orders' },
                { value: 'SUBMITTED', label: 'New (Submitted)' },
                { value: 'ACCEPTED', label: 'Accepted' },
                { value: 'PREPARING', label: 'Preparing' },
                { value: 'READY', label: 'Ready' },
                { value: 'COMPLETED', label: 'Completed' },
              ]}
            />
          </div>
          <Button variant="outline" onClick={() => void loadOrders()}>
            Refresh
          </Button>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        {filtered.length === 0 ? (
          <EmptyState
            title="No orders in this queue"
            description="New dine-in, takeaway, and delivery orders will appear here automatically."
          />
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {filtered.map((order) => (
              <Card key={order.id}>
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CardTitle style={{ fontSize: '1.05rem' }}>{order.order_number}</CardTitle>
                      <Badge variant="outline">{order.order_type}</Badge>
                      <Badge variant={order.order_status === 'COMPLETED' ? 'success' : 'outline'}>
                        {order.order_status}
                      </Badge>
                    </div>
                    <strong>
                      {order.currency_code} {(order.grand_total_minor / 100).toFixed(2)}
                    </strong>
                  </div>
                </CardHeader>
                <CardContent>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
                      {order.customer_name || 'Guest'} · Submitted{' '}
                      {new Date(order.submitted_at).toLocaleTimeString()}
                      {order.customer_notes ? ` · Note: ${order.customer_notes}` : ''}
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {(NEXT_ACTIONS[order.order_status] ?? []).map((act) => (
                        <Button
                          key={act.action}
                          aria-label={`${act.label} order ${order.order_number}`}
                          variant={
                            act.action === 'reject' || act.action === 'cancel'
                              ? 'outline'
                              : 'primary'
                          }
                          onClick={async () => {
                            if (!accessToken || !activeOrganization) return;
                            try {
                              await orderingApi.transitionOrder(
                                accessToken,
                                activeOrganization.id,
                                order.id,
                                act.action,
                                order.version,
                              );
                              notify({ title: `Order ${act.label}`, variant: 'success' });
                              await loadOrders();
                            } catch (err) {
                              notify({
                                title: 'Action failed',
                                description:
                                  err instanceof Error ? err.message : 'Unable to update order.',
                                variant: 'error',
                              });
                            }
                          }}
                        >
                          {act.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Stack>
    </PageContainer>
  );
}
