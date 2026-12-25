'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { BranchDTO, EffectiveConfigurationDTO, ServiceType } from '@menu-it/shared-types';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Dialog,
  DialogFooter,
  EmptyState,
  Grid,
  Input,
  Select,
  Spinner,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { menuApi, type MenuDTO } from '@/services/menu-api';
import { listRestaurantBranches } from '@/services/org-api';
import { publishingApi } from '@/services/publishing-api';
import { branchConfigApi } from '@/services/restaurant-config-api';

const SERVICE_TYPES: ServiceType[] = [
  'DINE_IN',
  'TAKEAWAY',
  'PICKUP',
  'DELIVERY',
  'CURBSIDE_PICKUP',
];

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

interface DayScheduleState {
  isClosed: boolean;
  opensAt: string;
  closesAt: string;
}

function makeDefaultSchedule(): Record<number, DayScheduleState> {
  const initial: Record<number, DayScheduleState> = {};
  for (let i = 0; i < 7; i += 1) {
    initial[i] = { isClosed: false, opensAt: '09:00', closesAt: '22:00' };
  }
  return initial;
}

function toApiTime(val: string): string {
  return val.length === 5 ? `${val}:00` : val;
}

function formatServiceLabel(serviceType: ServiceType): string {
  return serviceType
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}

export default function RestaurantBranchOverridesPage() {
  const params = useParams<{ restaurantId?: string }>();
  const restaurantId = typeof params?.restaurantId === 'string' ? params.restaurantId : '';
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);
  const organizationId = orgCtx?.activeOrganization?.id ?? '';

  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [menus, setMenus] = useState<MenuDTO[]>([]);
  const [publicSlug, setPublicSlug] = useState<string>('');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const [effectiveConfig, setEffectiveConfig] = useState<EffectiveConfigurationDTO | null>(null);

  const [displayNameOverride, setDisplayNameOverride] = useState('');
  const [publicPhoneOverride, setPublicPhoneOverride] = useState('');
  const [serviceOverrideEnabled, setServiceOverrideEnabled] = useState(false);
  const [serviceEnabledMap, setServiceEnabledMap] = useState<Record<string, boolean>>({
    DINE_IN: true,
    TAKEAWAY: true,
    PICKUP: true,
    DELIVERY: false,
    CURBSIDE_PICKUP: false,
  });
  const [scheduleOverrideEnabled, setScheduleOverrideEnabled] = useState(false);
  const [branchSchedule, setBranchSchedule] =
    useState<Record<number, DayScheduleState>>(makeDefaultSchedule);
  const [restrictMenus, setRestrictMenus] = useState(false);
  const [selectedMenuIds, setSelectedMenuIds] = useState<string[]>([]);
  const [defaultMenuId, setDefaultMenuId] = useState('');

  const [loadingBase, setLoadingBase] = useState(true);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const hydrateBranchForm = useCallback((cfg: EffectiveConfigurationDTO) => {
    setEffectiveConfig(cfg);
    setDisplayNameOverride(cfg.display_name_override ?? '');
    setPublicPhoneOverride(cfg.public_phone_override ?? '');
    setServiceOverrideEnabled(Boolean(cfg.service_override_enabled));
    setScheduleOverrideEnabled(Boolean(cfg.schedule_override_enabled));

    const nextSchedule = makeDefaultSchedule();
    const rawWeeklyHours = cfg.weekly_hours ?? {};
    if (Object.keys(rawWeeklyHours).length > 0) {
      for (let dow = 0; dow < 7; dow += 1) {
        const intervals = rawWeeklyHours[String(dow)] ?? [];
        if (intervals.length > 0) {
          nextSchedule[dow] = {
            isClosed: false,
            opensAt: intervals[0].opens_at.slice(0, 5),
            closesAt: intervals[0].closes_at.slice(0, 5),
          };
        } else {
          nextSchedule[dow] = { isClosed: true, opensAt: '09:00', closesAt: '22:00' };
        }
      }
    }
    setBranchSchedule(nextSchedule);

    const svcMap: Record<string, boolean> = {};
    for (const st of SERVICE_TYPES) {
      svcMap[st] = cfg.enabled_services.includes(st);
    }
    setServiceEnabledMap(svcMap);

    const rawMenuIds = cfg.settings?.menu_ids;
    if (Array.isArray(rawMenuIds)) {
      setRestrictMenus(true);
      setSelectedMenuIds(rawMenuIds.map(String));
    } else {
      setRestrictMenus(false);
      setSelectedMenuIds([]);
    }
    setDefaultMenuId(
      typeof cfg.settings?.default_menu_id === 'string' ? cfg.settings.default_menu_id : '',
    );
  }, []);

  useEffect(() => {
    if (!restaurantId) return;
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) {
      setLoadingBase(false);
      return;
    }
    if (orgCtx && !orgCtx.activeOrganization?.id) return;

    let cancelled = false;
    setLoadingBase(true);
    setError(null);

    const token = reqCtx.token ?? '';
    const orgId = organizationId || '';

    Promise.all([
      listRestaurantBranches(restaurantId, orgId, token),
      menuApi.listMenus(token, orgId, restaurantId),
      publishingApi.getOverview(token, orgId, restaurantId).catch(() => null),
    ])
      .then(([branchRes, menuRes, overviewRes]) => {
        if (cancelled) return;
        const nextBranches = branchRes.data ?? [];
        const nextMenus = menuRes.data ?? [];
        setBranches(nextBranches);
        setMenus(nextMenus);
        setPublicSlug(overviewRes?.data?.public_slug ?? '');
        setSelectedBranchId((prev) => {
          if (prev && nextBranches.some((b) => b.id === prev)) return prev;
          const active = nextBranches.find((b) => b.status === 'active');
          return active?.id ?? nextBranches[0]?.id ?? '';
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load branch configuration data.');
      })
      .finally(() => {
        if (!cancelled) setLoadingBase(false);
      });

    return () => {
      cancelled = true;
    };
  }, [restaurantId, organizationId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadEffectiveBranchConfig = useCallback(
    async (branchId: string) => {
      if (!branchId || !restaurantId) return;
      setLoadingConfig(true);
      setError(null);
      try {
        const res = await branchConfigApi.getConfiguration(branchId, restaurantId, reqCtx);
        if (res.data) {
          hydrateBranchForm(res.data);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load branch overrides.');
      } finally {
        setLoadingConfig(false);
      }
    },
    [restaurantId, reqCtx, hydrateBranchForm],
  );

  useEffect(() => {
    if (!selectedBranchId || !restaurantId) return;
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) {
      setLoadingBase(false);
      return;
    }
    if (orgCtx && !orgCtx.activeOrganization?.id) return;

    void loadEffectiveBranchConfig(selectedBranchId);
  }, [selectedBranchId, restaurantId, organizationId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  );

  const primaryMenuChoices = useMemo(() => {
    if (!restrictMenus) return menus;
    const allowed = new Set(selectedMenuIds);
    return menus.filter((m) => allowed.has(m.id));
  }, [menus, restrictMenus, selectedMenuIds]);

  const handleToggleMenu = (menuId: string, checked: boolean) => {
    setSelectedMenuIds((prev) => {
      const next = checked
        ? Array.from(new Set([...prev, menuId]))
        : prev.filter((id) => id !== menuId);
      if (defaultMenuId && !next.includes(defaultMenuId)) {
        setDefaultMenuId('');
      }
      return next;
    });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedBranchId || saving || resetting || isPending) return;
    setSaving(true);
    setError(null);
    setStatus(null);
    try {
      const resolvedDefaultMenu =
        defaultMenuId && (!restrictMenus || selectedMenuIds.includes(defaultMenuId))
          ? defaultMenuId
          : null;

      await branchConfigApi.updateConfiguration(
        selectedBranchId,
        restaurantId,
        {
          display_name_override: displayNameOverride,
          public_phone_override: publicPhoneOverride,
          service_override_enabled: serviceOverrideEnabled,
          schedule_override_enabled: scheduleOverrideEnabled,
          settings: {
            menu_ids: restrictMenus ? selectedMenuIds : null,
            default_menu_id: resolvedDefaultMenu,
          },
        },
        reqCtx,
      );

      if (serviceOverrideEnabled) {
        await branchConfigApi.updateServices(
          selectedBranchId,
          restaurantId,
          SERVICE_TYPES.map((st) => ({
            service_type: st,
            enabled: Boolean(serviceEnabledMap[st]),
            requires_customer_address: st === 'DELIVERY',
          })),
          reqCtx,
        );
      }

      if (scheduleOverrideEnabled) {
        await branchConfigApi.replaceHours(
          selectedBranchId,
          restaurantId,
          WEEKDAYS.map((_, idx) => {
            const d = branchSchedule[idx];
            return {
              day_of_week: idx,
              is_closed: d.isClosed,
              intervals: d.isClosed
                ? []
                : [
                    {
                      opens_at: toApiTime(d.opensAt),
                      closes_at: toApiTime(d.closesAt),
                      closes_next_day: d.closesAt <= d.opensAt,
                    },
                  ],
            };
          }),
          reqCtx,
        );
      }

      await loadEffectiveBranchConfig(selectedBranchId);
      setStatus('Branch overrides saved.');
      notify({ title: 'Branch overrides saved', variant: 'success' });
    } catch (err) {
      await loadEffectiveBranchConfig(selectedBranchId).catch(() => undefined);
      setError(err instanceof Error ? err.message : 'Failed to save branch overrides.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!selectedBranchId || resetting || saving || isPending) return;
    setResetting(true);
    setError(null);
    setStatus(null);
    try {
      await branchConfigApi.resetConfiguration(
        selectedBranchId,
        restaurantId,
        { reset_schedule: true, reset_services: true, reset_menus: true },
        reqCtx,
      );
      await loadEffectiveBranchConfig(selectedBranchId);
      setConfirmResetOpen(false);
      setStatus('Branch overrides reset to restaurant defaults.');
      notify({ title: 'Branch overrides reset', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset branch overrides.');
    } finally {
      setResetting(false);
    }
  };

  const previewUrl =
    publicSlug && activeBranch
      ? `/restaurants/${encodeURIComponent(publicSlug)}?branch=${encodeURIComponent(activeBranch.slug)}`
      : null;

  const branchDirectoryHref = organizationId
    ? `/dashboard/organizations/${organizationId}/restaurants/${restaurantId}/branches`
    : '/dashboard/organizations';

  const createBranchHref = organizationId
    ? `/dashboard/organizations/${organizationId}/restaurants/${restaurantId}/branches/new`
    : '/dashboard/organizations';

  return (
    <PageContainer
      title="Branch Overrides & Menu Selection"
      description="Assign branch-specific menus, display identity, phone contacts, and service availability."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${restaurantId}/settings` },
        { label: 'Branch Overrides' },
      ]}
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {previewUrl && (
            <Link
              href={previewUrl}
              target="_blank"
              style={{
                padding: '8px 14px',
                borderRadius: 8,
                border: '1px solid var(--border)',
                textDecoration: 'none',
                color: 'var(--foreground)',
                fontWeight: 500,
              }}
            >
              Preview Branch Storefront
            </Link>
          )}
          <Link href={branchDirectoryHref}>
            <Button variant="outline">Manage Locations</Button>
          </Link>
          <Link href={`/dashboard/restaurants/${restaurantId}/settings`}>
            <Button variant="outline">All Settings</Button>
          </Link>
        </div>
      }
    >
      <Stack gap="lg">
        {auth && auth.status === 'unauthenticated' && !auth.accessToken && (
          <Alert variant="info">
            Please{' '}
            <Link href={`/login?next=/dashboard/restaurants/${restaurantId}/settings/branches`}>
              sign in
            </Link>{' '}
            to manage branch overrides.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        {status && <Alert variant="success">{status}</Alert>}

        {auth && auth.status === 'unauthenticated' && !auth.accessToken ? null : loadingBase ? (
          <Card>
            <CardContent style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 24 }}>
              <Spinner />
              <span>Loading branch locations and menus...</span>
            </CardContent>
          </Card>
        ) : branches.length === 0 ? (
          <EmptyState
            title="No branches configured yet"
            description="Create a physical branch location first before configuring branch-specific menu selections or service overrides."
            action={
              <Link href={createBranchHref}>
                <Button>Add Branch Location</Button>
              </Link>
            }
          />
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>Active Branch Location</CardTitle>
              </CardHeader>
              <CardContent>
                <Grid minColumnWidth="260px" gap="md">
                  <Select
                    label="Branch location"
                    value={selectedBranchId}
                    onChange={(e) => {
                      setSelectedBranchId(e.target.value);
                      setStatus(null);
                    }}
                    options={branches.map((b) => ({
                      value: b.id,
                      label: `${b.name}${b.city ? ` (${b.city})` : ''} · ${b.slug}`,
                    }))}
                  />
                  {effectiveConfig && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        gap: 6,
                        padding: '8px 12px',
                        borderRadius: 8,
                        border: '1px solid var(--border)',
                        background: 'var(--surface-raised, var(--background))',
                      }}
                    >
                      <div
                        style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}
                      >
                        <strong>Effective Name:</strong>
                        <span>{effectiveConfig.display_name}</span>
                        <Badge variant="outline">Rev {effectiveConfig.revision}</Badge>
                      </div>
                      <div
                        style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}
                      >
                        <span
                          style={{ fontSize: 'var(--text-sm)', color: 'var(--muted-foreground)' }}
                        >
                          Services:
                        </span>
                        {effectiveConfig.enabled_services.map((svc) => (
                          <Badge key={svc} variant="primary">
                            {svc.replace('_', ' ')}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </Grid>
              </CardContent>
            </Card>

            <form onSubmit={handleSave}>
              <Stack gap="lg">
                <Card>
                  <CardHeader>
                    <CardTitle>Location Identity & Contact Overrides</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Grid minColumnWidth="260px" gap="md">
                      <Input
                        label="Display name override"
                        value={displayNameOverride}
                        onChange={(e) => setDisplayNameOverride(e.target.value)}
                        placeholder="Leave blank to inherit restaurant display name"
                        disabled={loadingConfig}
                      />
                      <Input
                        label="Public phone override"
                        value={publicPhoneOverride}
                        onChange={(e) => setPublicPhoneOverride(e.target.value)}
                        placeholder="Leave blank to inherit branch or restaurant phone"
                        disabled={loadingConfig}
                      />
                    </Grid>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Branch Menu Selection</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Stack gap="md">
                      <Checkbox
                        label="Restrict menus for this branch"
                        description="When unchecked, customers at this location can browse all published restaurant menus."
                        checked={restrictMenus}
                        disabled={loadingConfig}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRestrictMenus(checked);
                          if (checked && selectedMenuIds.length === 0 && menus.length > 0) {
                            const publishedOrAll = menus
                              .filter((m) => m.status === 'ACTIVE')
                              .map((m) => m.id);
                            setSelectedMenuIds(
                              publishedOrAll.length > 0 ? publishedOrAll : menus.map((m) => m.id),
                            );
                          }
                        }}
                      />

                      {restrictMenus && (
                        <div
                          style={{
                            padding: 12,
                            borderRadius: 8,
                            border: '1px solid var(--border)',
                            display: 'grid',
                            gap: 10,
                          }}
                        >
                          {menus.length === 0 ? (
                            <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                              No menus created yet. Create a menu first to assign it to a branch.
                            </p>
                          ) : (
                            menus.map((menu) => (
                              <div
                                key={menu.id}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 12,
                                }}
                              >
                                <Checkbox
                                  label={menu.name}
                                  description={menu.description ?? `Type: ${menu.menu_type}`}
                                  checked={selectedMenuIds.includes(menu.id)}
                                  disabled={loadingConfig}
                                  onChange={(e) => handleToggleMenu(menu.id, e.target.checked)}
                                />
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <Badge variant={menu.status === 'ACTIVE' ? 'success' : 'outline'}>
                                    {menu.status}
                                  </Badge>
                                  {menu.published_version_id && (
                                    <Badge variant="primary">Published</Badge>
                                  )}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}

                      <Select
                        label="Default menu for this location"
                        value={defaultMenuId}
                        disabled={loadingConfig}
                        onChange={(e) => setDefaultMenuId(e.target.value)}
                        options={[
                          { value: '', label: 'Auto (use restaurant default order)' },
                          ...primaryMenuChoices.map((m) => ({
                            value: m.id,
                            label: `${m.name}${m.published_version_id ? ' (Published)' : ''}`,
                          })),
                        ]}
                      />
                    </Stack>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Branch Service Mode Overrides</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Stack gap="md">
                      <Checkbox
                        label="Override restaurant service modes for this branch"
                        description="Enable to customize Dine-In, Takeaway, Pickup, Delivery, or Curbside specifically for this branch."
                        checked={serviceOverrideEnabled}
                        disabled={loadingConfig}
                        onChange={(e) => setServiceOverrideEnabled(e.target.checked)}
                      />

                      {serviceOverrideEnabled && (
                        <Grid minColumnWidth="220px" gap="sm">
                          {SERVICE_TYPES.map((st) => (
                            <Checkbox
                              key={st}
                              label={formatServiceLabel(st)}
                              checked={Boolean(serviceEnabledMap[st])}
                              disabled={loadingConfig}
                              onChange={(e) =>
                                setServiceEnabledMap((prev) => ({
                                  ...prev,
                                  [st]: e.target.checked,
                                }))
                              }
                            />
                          ))}
                        </Grid>
                      )}
                    </Stack>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Branch Operating Hours Override</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <Stack gap="md">
                      <Checkbox
                        label="Override weekly operating hours for this branch"
                        description="Enable to specify location-specific opening hours instead of inheriting restaurant hours."
                        checked={scheduleOverrideEnabled}
                        disabled={loadingConfig}
                        onChange={(e) => setScheduleOverrideEnabled(e.target.checked)}
                      />

                      {scheduleOverrideEnabled && (
                        <Stack gap="sm">
                          {WEEKDAYS.map((dayName, idx) => {
                            const row = branchSchedule[idx];
                            return (
                              <div
                                key={dayName}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                                  gap: 12,
                                  alignItems: 'center',
                                }}
                              >
                                <strong style={{ fontSize: 'var(--text-sm)' }}>{dayName}</strong>
                                <Checkbox
                                  label="Closed"
                                  checked={row.isClosed}
                                  disabled={loadingConfig}
                                  onChange={(e) =>
                                    setBranchSchedule((prev) => ({
                                      ...prev,
                                      [idx]: { ...prev[idx], isClosed: e.target.checked },
                                    }))
                                  }
                                />
                                <Input
                                  label={`${dayName} opens`}
                                  type="time"
                                  value={row.opensAt}
                                  disabled={loadingConfig || row.isClosed}
                                  onChange={(e) =>
                                    setBranchSchedule((prev) => ({
                                      ...prev,
                                      [idx]: { ...prev[idx], opensAt: e.target.value },
                                    }))
                                  }
                                />
                                <Input
                                  label={`${dayName} closes`}
                                  type="time"
                                  value={row.closesAt}
                                  disabled={loadingConfig || row.isClosed}
                                  onChange={(e) =>
                                    setBranchSchedule((prev) => ({
                                      ...prev,
                                      [idx]: { ...prev[idx], closesAt: e.target.value },
                                    }))
                                  }
                                />
                              </div>
                            );
                          })}
                        </Stack>
                      )}
                    </Stack>
                  </CardContent>
                </Card>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={saving || resetting || isPending || loadingConfig}
                    onClick={() => setConfirmResetOpen(true)}
                  >
                    Reset Branch Overrides
                  </Button>
                  <Button type="submit" loading={saving} disabled={isPending || loadingConfig}>
                    Save Branch Overrides
                  </Button>
                </div>
              </Stack>
            </form>
          </>
        )}
      </Stack>

      <Dialog
        open={confirmResetOpen}
        onClose={() => !resetting && setConfirmResetOpen(false)}
        title="Reset branch overrides?"
        description="All custom display names, phone numbers, service toggles, and menu filters for this branch will be cleared so it inherits restaurant defaults."
      >
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={resetting}
            onClick={() => setConfirmResetOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            loading={resetting}
            onClick={handleConfirmReset}
          >
            Confirm Reset
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
