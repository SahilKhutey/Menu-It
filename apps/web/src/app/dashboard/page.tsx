'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  Grid,
  Select,
  Spinner,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useRestaurantScope } from '@/hooks/useRestaurantScope';
import { formatMinorPrice } from '@/lib/format';
import { useToast } from '@/providers/ToastProvider';
import { menuApi, type MenuDTO, type MenuProductDTO } from '@/services/menu-api';
import {
  publishingApi,
  type AnalyticsSummaryDTO,
  type PublishingOverviewDTO,
} from '@/services/publishing-api';

interface QuickDestination {
  title: string;
  description: string;
  href: string;
  cta: string;
}

export default function DashboardOverviewPage() {
  const {
    accessToken,
    authStatus,
    organizations,
    activeOrganization,
    availableRestaurants,
    availableBranches,
    activeRestaurant,
    restaurantId,
    setRestaurantId,
    selectedBranchId,
    setSelectedBranchId,
    contextLoading,
    contextError,
  } = useRestaurantScope();
  const { notify } = useToast();

  const [overview, setOverview] = useState<PublishingOverviewDTO | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsSummaryDTO | null>(null);
  const [menus, setMenus] = useState<MenuDTO[]>([]);
  const [quickItems, setQuickItems] = useState<MenuProductDTO[]>([]);
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const restaurantBranches = useMemo(
    () => availableBranches.filter((branch) => branch.restaurant_id === restaurantId),
    [availableBranches, restaurantId],
  );

  const loadDashboard = useCallback(async () => {
    if (!accessToken || !activeOrganization?.id || !restaurantId) {
      setOverview(null);
      setAnalytics(null);
      setMenus([]);
      setQuickItems([]);
      return;
    }

    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const [ovRes, anRes, menusRes] = await Promise.all([
        publishingApi.getOverview(accessToken, activeOrganization.id, restaurantId),
        publishingApi
          .getAnalyticsSummary(accessToken, activeOrganization.id, restaurantId, 30)
          .catch(() => null),
        menuApi.listMenus(accessToken, activeOrganization.id, restaurantId).catch(() => {
          setOverviewError('Unable to load restaurant menus.');
          return null;
        }),
      ]);
      setOverview(ovRes.data ?? null);
      setAnalytics(anRes?.data ?? null);
      const loadedMenus = menusRes?.data ?? [];
      setMenus(loadedMenus);

      const primaryMenu = loadedMenus.find((m) => m.status === 'ACTIVE') ?? loadedMenus[0];
      if (primaryMenu) {
        const catsRes = await menuApi
          .listCategories(accessToken, activeOrganization.id, primaryMenu.id)
          .catch(() => null);
        const firstCat = (catsRes?.data ?? [])[0];
        if (firstCat) {
          const prodsRes = await menuApi
            .listProducts(accessToken, activeOrganization.id, firstCat.id)
            .catch(() => null);
          setQuickItems((prodsRes?.data ?? []).slice(0, 8));
        } else {
          setQuickItems([]);
        }
      } else {
        setQuickItems([]);
      }
    } catch (err) {
      setOverviewError(
        err instanceof Error ? err.message : 'Unable to load restaurant operations overview.',
      );
    } finally {
      setLoadingOverview(false);
    }
  }, [accessToken, activeOrganization?.id, restaurantId]);

  const handleQuickToggleAvailability = async (item: MenuProductDTO) => {
    if (!accessToken || !activeOrganization?.id) return;
    const nextAvailability =
      item.manual_availability === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE';
    setTogglingProductId(item.id);
    setOverviewError(null);
    try {
      const res = await menuApi.updateProductAvailability(
        accessToken,
        activeOrganization.id,
        item.id,
        nextAvailability,
      );
      if (res.data) {
        setQuickItems((prev) => prev.map((p) => (p.id === item.id ? res.data! : p)));
        notify({
          title:
            nextAvailability === 'AVAILABLE'
              ? `${item.name} marked available`
              : `${item.name} marked out of stock`,
          variant: 'success',
        });
      }
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Unable to update item availability.');
    } finally {
      setTogglingProductId(null);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const destinations: QuickDestination[] = restaurantId
    ? [
        {
          title: 'Menus & Catalog',
          description: 'Manage categories, menu items, variants, add-ons, and pricing.',
          href: '/menus',
          cta: 'Open Menus',
        },
        {
          title: 'QR Code Studio',
          description: 'Download table QR PNG/SVG sheets and inspect dining scan routes.',
          href: '/publishing/qr-codes',
          cta: 'Manage QR Codes',
        },
        {
          title: 'Live Orders',
          description: 'Monitor incoming dine-in, takeaway, and delivery customer orders.',
          href: '/orders',
          cta: 'View Orders',
        },
        {
          title: 'Kitchen Display',
          description: 'Track active preparation tickets across kitchen stations.',
          href: '/kitchen',
          cta: 'Open Kitchen',
        },
        {
          title: 'Visual Branding Studio',
          description: 'Customize theme presets, colors, fonts, logo, and cover visuals.',
          href: `/dashboard/restaurants/${restaurantId}/settings/branding`,
          cta: 'Edit Theme',
        },
        {
          title: 'Operating Hours',
          description: 'Configure weekly shifts, overnight service, and holiday schedules.',
          href: `/dashboard/restaurants/${restaurantId}/settings/hours`,
          cta: 'Manage Hours',
        },
        {
          title: 'Tables & Floor Plan',
          description: 'Manage dining zones, floor layouts, and live table sessions.',
          href: '/operations',
          cta: 'Open Floor',
        },
        {
          title: 'Publishing & Domains',
          description: 'Publish storefront changes, verify custom domains, and track status.',
          href: '/publishing',
          cta: 'Publishing Center',
        },
      ]
    : [];

  if (authStatus === 'loading' || contextLoading) {
    return (
      <PageContainer
        title="Operations Dashboard"
        description="Unified workspace overview across menus, storefront publishing, and live service."
      >
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
          <Spinner size="lg" label="Loading workspace overview" />
        </div>
      </PageContainer>
    );
  }

  if (authStatus === 'unauthenticated' || !accessToken) {
    return (
      <PageContainer
        title="Operations Dashboard"
        description="Sign in to access your organization and restaurant workspace."
      >
        <EmptyState
          title="Authentication required"
          description="Sign in with your hospitality operator account to manage menus, QR codes, and orders."
          action={
            <Link href="/login?next=/dashboard">
              <Button>Sign In</Button>
            </Link>
          }
        />
      </PageContainer>
    );
  }

  if (organizations.length === 0 || availableRestaurants.length === 0) {
    return (
      <PageContainer
        title="Operations Dashboard"
        description="Complete onboarding to launch your first digital menu and storefront."
      >
        <Stack gap="md">
          {contextError && <Alert variant="destructive">{contextError}</Alert>}
          <EmptyState
            title={
              organizations.length === 0
                ? 'Create your hospitality organization'
                : 'Add your first restaurant'
            }
            description={
              organizations.length === 0
                ? 'Start by creating an organization workspace for your restaurant group or venue.'
                : 'Your organization is ready. Add or select a restaurant location to configure menus and QR codes.'
            }
            action={
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <Link href="/onboarding/organization">
                  <Button>New Organization</Button>
                </Link>
                <Link href="/dashboard/organizations">
                  <Button variant="outline">Manage Organizations</Button>
                </Link>
              </div>
            }
          />
        </Stack>
      </PageContainer>
    );
  }

  const getReadinessFixLink = (key: string): { href: string; label: string } | null => {
    if (!restaurantId) return null;
    switch (key) {
      case 'display_name':
        return {
          href: `/dashboard/restaurants/${restaurantId}/settings/profile`,
          label: 'Edit Profile',
        };
      case 'enabled_services':
        return {
          href: `/dashboard/restaurants/${restaurantId}/settings/services`,
          label: 'Configure Services',
        };
      case 'menus_published':
        return { href: '/menus', label: 'Open Menus' };
      case 'profile_published':
        return { href: '/publishing', label: 'Publish Storefront' };
      case 'restaurant_active':
        return {
          href: `/dashboard/restaurants/${restaurantId}/settings`,
          label: 'Open Settings',
        };
      default:
        return null;
    }
  };

  const passedChecks = overview?.readiness_checks.filter((item) => item.passed).length ?? 0;
  const totalChecks = overview?.readiness_checks.length ?? 0;
  const analyticsTotals = Object.entries(analytics?.totals ?? {});

  return (
    <PageContainer
      title={activeRestaurant ? `${activeRestaurant.name} Overview` : 'Operations Dashboard'}
      description={
        activeOrganization
          ? `Workspace: ${activeOrganization.name} — storefront status, readiness checks, and quick operations.`
          : 'Storefront status, launch readiness, and quick operations.'
      }
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button variant="outline" loading={loadingOverview} onClick={() => void loadDashboard()}>
            Refresh
          </Button>
          {overview?.public_slug && (
            <Link href={`/r/${overview.public_slug}`} target="_blank">
              <Button variant="outline">View Live Storefront</Button>
            </Link>
          )}
          {restaurantId && (
            <Link href={`/dashboard/restaurants/${restaurantId}/settings`}>
              <Button>Restaurant Settings</Button>
            </Link>
          )}
        </div>
      }
    >
      <Stack gap="lg">
        {(contextError || overviewError) && (
          <Alert variant="destructive">{contextError ?? overviewError}</Alert>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 16,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ minWidth: 260, maxWidth: 360, flex: '1 1 260px' }}>
            <Select
              label="Active Restaurant"
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
              options={availableRestaurants.map((restaurant) => ({
                value: restaurant.id,
                label: restaurant.name,
              }))}
            />
          </div>
          {restaurantBranches.length > 0 && (
            <div style={{ minWidth: 220, maxWidth: 320, flex: '1 1 220px' }}>
              <Select
                label="Active Branch"
                value={selectedBranchId ?? ''}
                onChange={(e) => setSelectedBranchId(e.target.value || null)}
                options={[
                  { value: '', label: 'All Branches / Default' },
                  ...restaurantBranches.map((branch) => ({
                    value: branch.id,
                    label: branch.name,
                  })),
                ]}
              />
            </div>
          )}
          {loadingOverview && (
            <span style={{ fontSize: '0.875rem', color: 'var(--color-muted-foreground)' }}>
              Refreshing restaurant status...
            </span>
          )}
        </div>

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
                    <CardTitle>Storefront Health &amp; Reach</CardTitle>
                    <Badge
                      variant={overview.publication_status === 'published' ? 'success' : 'outline'}
                    >
                      {overview.publication_status === 'published' ? 'LIVE' : 'DRAFT'}
                    </Badge>
                  </div>
                  <Link href="/publishing">
                    <Button size="sm" variant="outline">
                      Open Publishing Center
                    </Button>
                  </Link>
                </div>
              </CardHeader>
              <CardContent>
                <Grid minColumnWidth="13rem" gap="md">
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: '1px solid var(--border, #e5e7eb)',
                    }}
                  >
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      Published Menus
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                      {overview.published_menus} / {overview.total_menus}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: '1px solid var(--border, #e5e7eb)',
                    }}
                  >
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      Active QR Codes
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                      {overview.active_qr_codes}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: '1px solid var(--border, #e5e7eb)',
                    }}
                  >
                    <div style={{ fontSize: 12, color: 'var(--color-muted-foreground)' }}>
                      Launch Checks
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>
                      {passedChecks} / {totalChecks}
                    </div>
                  </div>
                  {analyticsTotals.slice(0, 3).map(([metricKey, total]) => (
                    <div
                      key={metricKey}
                      style={{
                        padding: 14,
                        borderRadius: 10,
                        border: '1px solid var(--border, #e5e7eb)',
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          color: 'var(--color-muted-foreground)',
                          textTransform: 'capitalize',
                        }}
                      >
                        {metricKey.replace(/_/g, ' ')} ({analytics?.days ?? 30}d)
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{total}</div>
                    </div>
                  ))}
                </Grid>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Launch Readiness Checklist</CardTitle>
              </CardHeader>
              <CardContent>
                <Stack gap="xs">
                  {overview.readiness_checks.map((check) => {
                    const fixLink = !check.passed ? getReadinessFixLink(check.key) : null;
                    return (
                      <div
                        key={check.key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          flexWrap: 'wrap',
                          padding: '6px 0',
                          borderBottom: '1px solid var(--border, #f4f4f5)',
                        }}
                      >
                        <span>{check.label}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {fixLink && (
                            <Link href={fixLink.href}>
                              <Button size="sm" variant="outline">
                                {fixLink.label}
                              </Button>
                            </Link>
                          )}
                          <Badge variant={check.passed ? 'success' : 'warning'}>
                            {check.passed ? 'Ready' : 'Action Needed'}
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

        {menus.length > 0 && (
          <Card>
            <CardHeader>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <CardTitle>Menus &amp; Quick Item Availability</CardTitle>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Link href="/products">
                    <Button size="sm" variant="outline">
                      All Dishes
                    </Button>
                  </Link>
                  <Link href="/menus">
                    <Button size="sm" variant="outline">
                      All Menus
                    </Button>
                  </Link>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Stack gap="md">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {menus.map((menu) => (
                    <Link key={menu.id} href={`/menus/${menu.id}`}>
                      <Button size="sm" variant="outline">
                        {menu.name} ({menu.status})
                      </Button>
                    </Link>
                  ))}
                </div>
                {quickItems.length > 0 && (
                  <Stack gap="xs">
                    {quickItems.map((item) => (
                      <div
                        key={item.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                          padding: '8px 0',
                          borderBottom: '1px solid var(--border, #f4f4f5)',
                        }}
                      >
                        <div>
                          <strong>{item.name}</strong>{' '}
                          <span style={{ fontSize: '0.875rem', opacity: 0.75 }}>
                            {formatMinorPrice(item.base_price_minor, item.currency_code)}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Badge
                            variant={
                              item.manual_availability === 'AVAILABLE' ? 'success' : 'warning'
                            }
                          >
                            {item.manual_availability}
                          </Badge>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={togglingProductId === item.id}
                            onClick={() => void handleQuickToggleAvailability(item)}
                          >
                            {item.manual_availability === 'AVAILABLE'
                              ? 'Mark Out'
                              : 'Mark Available'}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </Stack>
                )}
              </Stack>
            </CardContent>
          </Card>
        )}

        <div>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 600, marginBottom: '12px' }}>
            Quick Operations
          </h2>
          <Grid minColumnWidth="16rem" gap="md">
            {destinations.map((dest) => (
              <Card key={dest.title}>
                <CardHeader>
                  <CardTitle>{dest.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <Stack gap="md">
                    <p style={{ margin: 0, fontSize: '0.875rem', opacity: 0.8 }}>
                      {dest.description}
                    </p>
                    <div>
                      <Link href={dest.href}>
                        <Button variant="outline" size="sm">
                          {dest.cta}
                        </Button>
                      </Link>
                    </div>
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Grid>
        </div>
      </Stack>
    </PageContainer>
  );
}
