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
  Dialog,
  DialogFooter,
  Spinner,
  Stack,
} from '@menu-it/ui';
import Link from 'next/link';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { formatMinorPrice } from '@/lib/format';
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
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    setLoading(true);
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
      } else {
        setSubscription(null);
        setInvoices([]);
      }
    } catch (err) {
      setSubscription(null);
      setInvoices([]);
      setError(err instanceof Error ? err.message : 'Unable to load subscription billing.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization]);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  return (
    <PageContainer
      title="SaaS Subscription & Billing"
      description="Manage your Menu-It organization plan, entitlements, and subscription invoices."
      actions={
        <Button variant="outline" loading={loading} onClick={() => void loadBilling()}>
          Refresh
        </Button>
      }
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/billing">sign in</Link> to manage your organization
            subscription and invoices.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {loading && plans.length === 0 && (
          <Card>
            <CardContent style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 20 }}>
              <Spinner />
              <span>Loading subscription plans and invoices...</span>
            </CardContent>
          </Card>
        )}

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
                  <Button variant="outline" onClick={() => setConfirmCancel(true)}>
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
          {plans.map((plan) => {
            const isCurrent =
              subscription?.plan_id === plan.id && subscription?.status === 'ACTIVE';
            return (
              <Card key={plan.id}>
                <CardHeader>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <CardTitle>{plan.name}</CardTitle>
                    {isCurrent && <Badge variant="success">Current</Badge>}
                  </div>
                </CardHeader>
                <CardContent>
                  <Stack gap="sm">
                    <div style={{ fontSize: 22, fontWeight: 700 }}>
                      {formatMinorPrice(plan.price_minor, plan.currency_code)} /{' '}
                      {plan.billing_interval.toLowerCase()}
                    </div>
                    {plan.description && (
                      <p style={{ fontSize: 13, color: 'var(--muted-foreground)', margin: 0 }}>
                        {plan.description}
                      </p>
                    )}
                    {plan.entitlements && Object.keys(plan.entitlements).length > 0 && (
                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: 18,
                          fontSize: 12,
                          color: 'var(--muted-foreground)',
                          display: 'grid',
                          gap: 2,
                        }}
                      >
                        {plan.trial_days > 0 && <li>{plan.trial_days}-day trial</li>}
                        {typeof plan.entitlements.max_restaurants === 'number' && (
                          <li>Up to {plan.entitlements.max_restaurants} restaurants</li>
                        )}
                        {typeof plan.entitlements.max_branches_per_restaurant === 'number' && (
                          <li>
                            Up to {plan.entitlements.max_branches_per_restaurant} branches per
                            restaurant
                          </li>
                        )}
                        {typeof plan.entitlements.max_active_staff === 'number' && (
                          <li>Up to {plan.entitlements.max_active_staff} active staff</li>
                        )}
                      </ul>
                    )}
                    <Button
                      disabled={isCurrent || !accessToken || !activeOrganization}
                      variant={isCurrent ? 'outline' : 'primary'}
                      onClick={async () => {
                        if (!accessToken || !activeOrganization) return;
                        setError(null);
                        try {
                          const subRes = await paymentsApi.subscribe(
                            accessToken,
                            activeOrganization.id,
                            plan.plan_code,
                          );
                          const msg =
                            subRes.data?.status === 'PENDING_PAYMENT'
                              ? `Invoice issued for ${plan.name}. Confirm payment below to activate.`
                              : `Subscribed to ${plan.name}`;
                          notify({ title: msg, variant: 'success' });
                          await loadBilling();
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to update subscription.',
                          );
                        }
                      }}
                    >
                      {isCurrent ? 'Active Plan' : `Select ${plan.name}`}
                    </Button>
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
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
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                      padding: 10,
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                    }}
                  >
                    <span>
                      <strong>{inv.invoice_number}</strong> · {inv.status}
                      {inv.issued_at ? ` · ${new Date(inv.issued_at).toLocaleDateString()}` : ''}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <strong>{formatMinorPrice(inv.amount_minor, inv.currency_code)}</strong>
                      {inv.status === 'ISSUED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            if (!accessToken || !activeOrganization) return;
                            setError(null);
                            try {
                              await paymentsApi.confirmSubscriptionInvoicePayment(
                                accessToken,
                                activeOrganization.id,
                                inv.id,
                              );
                              notify({
                                title: 'Invoice paid & plan activated',
                                variant: 'success',
                              });
                              await loadBilling();
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Unable to settle invoice.',
                              );
                            }
                          }}
                        >
                          Confirm Payment
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </Stack>
            )}
            <p
              style={{
                margin: '12px 0 0',
                fontSize: 12,
                color: 'var(--muted-foreground)',
              }}
            >
              In production, issued invoices are settled via verified payment gateway webhooks or
              platform admin approval.
            </p>
          </CardContent>
        </Card>
      </Stack>
      <Dialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title="Cancel subscription?"
        description="Your organization will lose access to paid plan features after cancellation."
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirmCancel(false)}>
            Keep Subscription
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              setConfirmCancel(false);
              if (!accessToken || !activeOrganization) return;
              setError(null);
              try {
                await paymentsApi.cancelSubscription(accessToken, activeOrganization.id);
                notify({ title: 'Subscription cancelled', variant: 'info' });
                await loadBilling();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to cancel subscription.');
              }
            }}
          >
            Cancel Subscription
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
