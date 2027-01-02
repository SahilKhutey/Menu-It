'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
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
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useRestaurantScope } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import {
  publishingApi,
  type AnalyticsSummaryDTO,
  type CustomDomainDTO,
  type PublishingOverviewDTO,
} from '@/services/publishing-api';

export default function PublishingControlCenterPage() {
  const { accessToken, activeOrganization, availableRestaurants, restaurantId, setRestaurantId } =
    useRestaurantScope();
  const { notify } = useToast();

  const [overview, setOverview] = useState<PublishingOverviewDTO | null>(null);
  const [domains, setDomains] = useState<CustomDomainDTO[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryDTO | null>(null);
  const [newDomain, setNewDomain] = useState('');
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [confirmRemoveDomain, setConfirmRemoveDomain] = useState<CustomDomainDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setLoading(true);
    setError(null);
    try {
      const [ovRes, domRes, anRes] = await Promise.all([
        publishingApi.getOverview(accessToken, activeOrganization.id, restaurantId),
        publishingApi.listCustomDomains(accessToken, activeOrganization.id, restaurantId),
        publishingApi.getAnalyticsSummary(accessToken, activeOrganization.id, restaurantId, 30),
      ]);
      setOverview(ovRes.data);
      setDomains(domRes.data ?? []);
      setAnalytics(anRes.data);
    } catch (err) {
      setOverview(null);
      setDomains([]);
      setAnalytics(null);
      setError(err instanceof Error ? err.message : 'Failed to load publishing overview.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, restaurantId]);

  useEffect(() => {
    setOverview(null);
    setDomains([]);
    setAnalytics(null);
    void loadData();
  }, [loadData]);

  async function handlePublishToggle() {
    if (!accessToken || !activeOrganization || !restaurantId || !overview) return;
    try {
      if (overview.publication_status === 'published') {
        await publishingApi.unpublishRestaurant(accessToken, activeOrganization.id, restaurantId);
        notify({ title: 'Storefront unpublished', variant: 'info' });
      } else {
        await publishingApi.publishRestaurant(
          accessToken,
          activeOrganization.id,
          restaurantId,
          overview.public_slug,
        );
        notify({ title: 'Storefront published live', variant: 'success' });
      }
      await loadData();
    } catch (err) {
      notify({
        title: 'Publication failed',
        description: err instanceof Error ? err.message : 'Unable to update publication status.',
        variant: 'error',
      });
    }
  }

  async function handleAddDomain(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !restaurantId || !newDomain.trim()) return;
    try {
      await publishingApi.registerCustomDomain(
        accessToken,
        activeOrganization.id,
        restaurantId,
        newDomain.trim(),
      );
      setNewDomain('');
      notify({ title: 'Custom domain registered', variant: 'success' });
      await loadData();
    } catch (err) {
      notify({
        title: 'Domain error',
        description: err instanceof Error ? err.message : 'Unable to register domain.',
        variant: 'error',
      });
    }
  }

  return (
    <PageContainer
      title="Publishing Control Center"
      description="Manage public storefront status, custom domains, QR distribution, and menu engagement."
      actions={
        <Button variant="outline" loading={loading} onClick={() => void loadData()}>
          Refresh
        </Button>
      }
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/publishing">sign in</Link> to manage storefront
            publishing and custom domains.
          </Alert>
        )}
        {availableRestaurants.length > 0 && (
          <div style={{ maxWidth: 340 }}>
            <Select
              label="Restaurant"
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
              options={availableRestaurants.map((r) => ({ value: r.id, label: r.name }))}
            />
          </div>
        )}

        {error && <Alert variant="destructive">{error}</Alert>}

        {overview && (
          <>
            <Card>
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <CardTitle>Public Storefront Status</CardTitle>
                    <Badge
                      variant={overview.publication_status === 'published' ? 'success' : 'outline'}
                    >
                      {overview.publication_status.toUpperCase()}
                    </Badge>
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Link href={`/restaurants/${overview.public_slug}`} target="_blank">
                      <Button variant="outline">Open Public Menu</Button>
                    </Link>
                    <Link href="/publishing/qr-codes">
                      <Button variant="outline">
                        Manage QR Codes ({overview.active_qr_codes})
                      </Button>
                    </Link>
                    <Button
                      onClick={() => {
                        if (overview.publication_status === 'published') {
                          setConfirmUnpublish(true);
                        } else {
                          void handlePublishToggle();
                        }
                      }}
                      disabled={loading}
                    >
                      {overview.publication_status === 'published'
                        ? 'Unpublish'
                        : 'Publish Storefront'}
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <Stack gap="sm">
                  <div
                    style={{
                      fontSize: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong>Public URL:</strong> <code>{overview.public_url}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(overview.public_url);
                          notify({ title: 'Public URL copied', variant: 'success' });
                        } catch {
                          notify({ title: 'Copy failed', variant: 'error' });
                        }
                      }}
                    >
                      Copy
                    </Button>
                  </div>
                  <div
                    style={{
                      fontSize: 14,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flexWrap: 'wrap',
                    }}
                  >
                    <strong>Short QR Entry:</strong> <code>{overview.short_url}</code>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(overview.short_url);
                          notify({ title: 'Short QR URL copied', variant: 'success' });
                        } catch {
                          notify({ title: 'Copy failed', variant: 'error' });
                        }
                      }}
                    >
                      Copy
                    </Button>
                  </div>
                  <div style={{ fontSize: 14 }}>
                    <strong>Published Menus:</strong> {overview.published_menus} /{' '}
                    {overview.total_menus}
                  </div>
                </Stack>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Launch Readiness Checklist</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="xs">
                  {overview.readiness_checks.map((chk) => {
                    const fixHref =
                      chk.passed || !restaurantId
                        ? null
                        : chk.key === 'display_name'
                          ? `/dashboard/restaurants/${restaurantId}/settings/profile`
                          : chk.key === 'enabled_services'
                            ? `/dashboard/restaurants/${restaurantId}/settings/services`
                            : chk.key === 'menus_published'
                              ? '/menus'
                              : chk.key === 'restaurant_active'
                                ? `/dashboard/restaurants/${restaurantId}/settings`
                                : null;
                    return (
                      <div
                        key={chk.key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          flexWrap: 'wrap',
                          padding: '6px 0',
                        }}
                      >
                        <span>{chk.label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {fixHref && (
                            <Link href={fixHref}>
                              <Button size="sm" variant="outline">
                                Fix
                              </Button>
                            </Link>
                          )}
                          <Badge variant={chk.passed ? 'success' : 'outline'}>
                            {chk.passed ? 'Ready' : 'Pending'}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                </Stack>
              </CardContent>
            </Card>
          </>
        )}

        {analytics && (
          <Card>
            <CardHeader>
              <CardTitle>Engagement Summary (Last {analytics.days} Days)</CardTitle>
            </CardHeader>
            <CardContent>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                  gap: 12,
                }}
              >
                {Object.entries(analytics.totals).map(([key, total]) => (
                  <div
                    key={key}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--muted-foreground)',
                        textTransform: 'uppercase',
                      }}
                    >
                      {key.replace('_', ' ')}
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{total}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Custom Domains</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <form
                onSubmit={handleAddDomain}
                style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
              >
                <div style={{ flex: '1 1 260px' }}>
                  <Input
                    label="Custom Domain"
                    placeholder="menu.myrestaurant.com"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                  />
                </div>
                <div style={{ alignSelf: 'flex-end' }}>
                  <Button type="submit">Add Domain</Button>
                </div>
              </form>

              {domains.length === 0 ? (
                <p style={{ color: 'var(--muted-foreground)', margin: 0 }}>
                  No custom domains configured yet.
                </p>
              ) : (
                <Stack gap="sm">
                  {domains.map((dom) => (
                    <div
                      key={dom.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                        padding: 12,
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{dom.domain}</div>
                        <div
                          style={{
                            fontSize: 12,
                            color: 'var(--muted-foreground)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span>
                            TXT <code>_menu-it-verify.{dom.domain}</code> ={' '}
                            <code>{dom.verification_token}</code>
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`Copy TXT token for ${dom.domain}`}
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(dom.verification_token);
                                notify({ title: 'Verification token copied', variant: 'success' });
                              } catch {
                                notify({ title: 'Copy failed', variant: 'error' });
                              }
                            }}
                          >
                            Copy TXT
                          </Button>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Badge variant={dom.status === 'active' ? 'success' : 'outline'}>
                          {dom.status}
                        </Badge>
                        <Button
                          variant="outline"
                          aria-label={`Verify DNS for domain ${dom.domain}`}
                          onClick={async () => {
                            if (!accessToken || !activeOrganization) return;
                            setError(null);
                            try {
                              await publishingApi.verifyCustomDomain(
                                accessToken,
                                activeOrganization.id,
                                restaurantId,
                                dom.id,
                              );
                              await loadData();
                            } catch (err) {
                              setError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to verify custom domain.',
                              );
                            }
                          }}
                        >
                          Verify DNS
                        </Button>
                        <Button
                          variant="outline"
                          aria-label={`Remove domain ${dom.domain}`}
                          onClick={() => setConfirmRemoveDomain(dom)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </Stack>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Stack>
      <Dialog
        open={Boolean(confirmRemoveDomain)}
        onClose={() => setConfirmRemoveDomain(null)}
        title="Remove custom domain?"
        description={
          confirmRemoveDomain
            ? `Remove "${confirmRemoveDomain.domain}" from this restaurant? Traffic pointed to that domain will stop resolving your menu.`
            : undefined
        }
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirmRemoveDomain(null)}>
            Keep Domain
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = confirmRemoveDomain;
              setConfirmRemoveDomain(null);
              if (!target || !accessToken || !activeOrganization) return;
              setError(null);
              try {
                await publishingApi.deleteCustomDomain(
                  accessToken,
                  activeOrganization.id,
                  restaurantId,
                  target.id,
                );
                notify({ title: `Removed ${target.domain}`, variant: 'info' });
                await loadData();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to remove custom domain.');
              }
            }}
          >
            Remove Domain
          </Button>
        </DialogFooter>
      </Dialog>
      <Dialog
        open={confirmUnpublish}
        onClose={() => setConfirmUnpublish(false)}
        title="Unpublish live storefront?"
        description="Diners scanning existing printed QR codes will not be able to browse or order until you republish."
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setConfirmUnpublish(false)}>
            Keep Published
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              setConfirmUnpublish(false);
              void handlePublishToggle();
            }}
          >
            Unpublish Storefront
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
