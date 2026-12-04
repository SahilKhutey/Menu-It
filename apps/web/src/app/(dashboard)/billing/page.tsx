'use client';

import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, CardContent, CardHeader, CardTitle, Stack } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  paymentsApi,
  type SubscriptionDTO,
  type SubscriptionInvoiceDTO,
  type SubscriptionPlanDTO,
} from '@/services/payments-api';

export default function SaaSBillingPage() {
  const { accessToken } = useAuth();
  const { activeOrganization } = useActiveOrganization();
  const { notify } = useToast();

  const [plans, setPlans] = useState<SubscriptionPlanDTO[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionDTO | null>(null);
  const [invoices, setInvoices] = useState<SubscriptionInvoiceDTO[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    setError(null);
    try {
      const plansRes = await paymentsApi.listPlans();
      setPlans(plansRes.data ?? []);
      if (accessToken && activeOrganization) {
        const [subRes, invRes] = await Promise.all([
          paymentsApi.getSubscription(accessToken, activeOrganization.id),
          paymentsApi.listSubscriptionInvoices(accessToken, activeOrganization.id),
        ]);
        setSubscription(subRes.data);
        setInvoices(invRes.data ?? []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load subscription billing.');
    }
  }, [accessToken, activeOrganization]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  return (
    <PageContainer
      title="SaaS Subscription & Billing"
      description="Manage your Menu-It organization plan, entitlements, and subscription invoices."
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}

        {subscription && (
          <Card>
            <CardHeader>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <CardTitle>Current Subscription</CardTitle>
                <Badge variant={subscription.status === 'ACTIVE' ? 'success' : 'outline'}>
                  {subscription.status}
                </Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>
                  Period ends: {new Date(subscription.current_period_end).toLocaleDateString()}
                </div>
                {subscription.status === 'ACTIVE' && (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      if (!accessToken || !activeOrganization) return;
                      setError(null);
                      try {
                        await paymentsApi.cancelSubscription(accessToken, activeOrganization.id);
                        notify({ title: 'Subscription cancelled', variant: 'info' });
                        await loadBilling();
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Unable to cancel subscription.',
                        );
                      }
                    }}
                  >
                    Cancel Subscription
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 14,
          }}
        >
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <CardTitle>{plan.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="sm">
                  <div style={{ fontSize: 22, fontWeight: 700 }}>
                    {plan.currency_code} {(plan.price_minor / 100).toFixed(2)} /{' '}
                    {plan.billing_interval.toLowerCase()}
                  </div>
                  {plan.description && (
                    <p style={{ fontSize: 13, color: 'var(--muted-foreground)', margin: 0 }}>
                      {plan.description}
                    </p>
                  )}
                  <Button
                    onClick={async () => {
                      if (!accessToken || !activeOrganization) return;
                      setError(null);
                      try {
                        await paymentsApi.subscribe(
                          accessToken,
                          activeOrganization.id,
                          plan.plan_code,
                        );
                        notify({ title: `Subscribed to ${plan.name}`, variant: 'success' });
                        await loadBilling();
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Unable to update subscription.',
                        );
                      }
                    }}
                  >
                    Select {plan.name}
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Subscription Invoices</CardTitle>
          </CardHeader>
          <CardContent>
            {invoices.length === 0 ? (
              <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                No subscription invoices yet.
              </p>
            ) : (
              <Stack gap="sm">
                {invoices.map((inv) => (
                  <div
                    key={inv.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                    }}
                  >
                    <span>
                      <strong>{inv.invoice_number}</strong> · {inv.status}
                    </span>
                    <strong>
                      {inv.currency_code} {(inv.amount_minor / 100).toFixed(2)}
                    </strong>
                  </div>
                ))}
              </Stack>
            )}
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
