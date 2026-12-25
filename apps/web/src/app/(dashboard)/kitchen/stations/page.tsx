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
  EmptyState,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  kitchenApi,
  type KitchenStationDTO,
  type KitchenStationRouteDTO,
} from '@/services/kitchen-api';
import { menuApi } from '@/services/menu-api';

interface RouteOption {
  id: string;
  label: string;
}

export default function KitchenStationsPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableBranches, selectedRestaurantId, availableRestaurants } =
    useActiveOrganization();
  const { notify } = useToast();

  const [branchId, setBranchId] = useState('');
  const [stations, setStations] = useState<KitchenStationDTO[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [stationType, setStationType] = useState('HOT_KITCHEN');
  const [editingStation, setEditingStation] = useState<KitchenStationDTO | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState('HOT_KITCHEN');
  const [editDefault, setEditDefault] = useState(false);
  const [deletingStation, setDeletingStation] = useState<KitchenStationDTO | null>(null);
  const [routingStation, setRoutingStation] = useState<KitchenStationDTO | null>(null);
  const [routes, setRoutes] = useState<KitchenStationRouteDTO[]>([]);
  const [categoryOptions, setCategoryOptions] = useState<RouteOption[]>([]);
  const [productOptions, setProductOptions] = useState<RouteOption[]>([]);
  const [routeTargetType, setRouteTargetType] = useState<'category' | 'product'>('category');
  const [routeTargetId, setRouteTargetId] = useState('');
  const [routePrepSeconds, setRoutePrepSeconds] = useState('300');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedBranchRestaurantId =
    availableBranches.find((b) => b.id === branchId)?.restaurant_id ||
    selectedRestaurantId ||
    availableRestaurants[0]?.id ||
    '';

  const loadCatalogOptions = useCallback(async () => {
    if (!accessToken || !activeOrganization || !selectedBranchRestaurantId) return;
    try {
      const menusRes = await menuApi.listMenus(
        accessToken,
        activeOrganization.id,
        selectedBranchRestaurantId,
      );
      const cats: RouteOption[] = [];
      const prods: RouteOption[] = [];
      for (const menu of menusRes.data ?? []) {
        const catRes = await menuApi
          .listCategories(accessToken, activeOrganization.id, menu.id)
          .catch(() => ({ data: [] }));
        for (const cat of catRes.data ?? []) {
          cats.push({ id: cat.id, label: `${menu.name} › ${cat.name}` });
          const prodRes = await menuApi
            .listProducts(accessToken, activeOrganization.id, cat.id)
            .catch(() => ({ data: [] }));
          for (const prod of prodRes.data ?? []) {
            prods.push({ id: prod.id, label: `${cat.name} › ${prod.name}` });
          }
        }
      }
      setCategoryOptions(cats);
      setProductOptions(prods);
    } catch {
      // Non-blocking fallback to manual UUID input
    }
  }, [accessToken, activeOrganization, selectedBranchRestaurantId]);

  useEffect(() => {
    if (!branchId && availableBranches.length > 0) {
      setBranchId(availableBranches[0].id);
    }
  }, [availableBranches, branchId]);

  const loadStations = useCallback(async () => {
    if (!accessToken || !activeOrganization || !branchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await kitchenApi.listStations(accessToken, activeOrganization.id, branchId);
      setStations(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load stations.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, branchId]);

  useEffect(() => {
    setStations([]);
    setRoutes([]);
    setRoutingStation(null);
    setEditingStation(null);
    setDeletingStation(null);
    void loadStations();
  }, [loadStations]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !branchId || !name.trim() || !code.trim()) return;
    setError(null);
    try {
      await kitchenApi.createStation(accessToken, activeOrganization.id, branchId, {
        name: name.trim(),
        code: code.trim(),
        station_type: stationType,
        is_default: stations.length === 0,
      });
      setName('');
      setCode('');
      notify({ title: 'Kitchen station created', variant: 'success' });
      await loadStations();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create station.';
      setError(message);
      notify({
        title: 'Create station failed',
        description: message,
        variant: 'error',
      });
    }
  }

  return (
    <PageContainer
      title="Kitchen Stations"
      description="Configure preparation stations and routing defaults for each branch."
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/kitchen/stations">sign in</Link> to manage kitchen
            stations.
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
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Button variant="outline" loading={loading} onClick={() => void loadStations()}>
              Refresh
            </Button>
            <Link href="/kitchen">
              <Button variant="outline">Back to Kitchen Display</Button>
            </Link>
          </div>
        </div>

        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to configure kitchen stations.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Add Kitchen Station</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Input
                label="Station Name"
                placeholder="Grill Station"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
              <Input
                label="Code"
                placeholder="GRILL"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
              />
              <Select
                label="Station Type"
                value={stationType}
                onChange={(e) => setStationType(e.target.value)}
                options={[
                  { value: 'HOT_KITCHEN', label: 'Hot Kitchen' },
                  { value: 'GRILL', label: 'Grill' },
                  { value: 'FRYER', label: 'Fryer' },
                  { value: 'COLD_KITCHEN', label: 'Cold Kitchen' },
                  { value: 'BEVERAGE', label: 'Beverage' },
                  { value: 'PACKING', label: 'Packing / Expo' },
                ]}
              />
              <div style={{ alignSelf: 'flex-end' }}>
                <Button type="submit" disabled={!accessToken || !branchId}>
                  Create Station
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {stations.length === 0 ? (
          <EmptyState
            title="No stations configured"
            description="Add your first station above to route incoming kitchen items."
          />
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {stations.map((s) => (
              <Card key={s.id}>
                <CardContent style={{ padding: 14 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <strong>{s.name}</strong> ({s.code})
                    </div>
                    <div
                      style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}
                    >
                      <Badge variant="outline">{s.station_type}</Badge>
                      {s.is_default && <Badge variant="success">Default</Badge>}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          setRoutingStation(s);
                          setRouteTargetId('');
                          if (!accessToken || !activeOrganization) return;
                          void loadCatalogOptions();
                          try {
                            const res = await kitchenApi.listStationRoutes(
                              accessToken,
                              activeOrganization.id,
                              s.id,
                            );
                            setRoutes(res.data ?? []);
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to load station routes.',
                            );
                          }
                        }}
                      >
                        Routes
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingStation(s);
                          setEditName(s.name);
                          setEditType(s.station_type);
                          setEditDefault(s.is_default);
                        }}
                      >
                        Edit
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDeletingStation(s)}>
                        Remove
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Stack>

      <Dialog
        open={Boolean(editingStation)}
        onClose={() => setEditingStation(null)}
        title={editingStation ? `Edit ${editingStation.name}` : 'Edit station'}
      >
        <Stack gap="md">
          <Input
            label="Station Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            required
          />
          <Select
            label="Station Type"
            value={editType}
            onChange={(e) => setEditType(e.target.value)}
            options={[
              { value: 'HOT_KITCHEN', label: 'Hot Kitchen' },
              { value: 'GRILL', label: 'Grill' },
              { value: 'FRYER', label: 'Fryer' },
              { value: 'COLD_KITCHEN', label: 'Cold Kitchen' },
              { value: 'BEVERAGE', label: 'Beverage' },
              { value: 'PACKING', label: 'Packing / Expo' },
            ]}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            <input
              type="checkbox"
              checked={editDefault}
              onChange={(e) => setEditDefault(e.target.checked)}
            />
            Default station for unrouted items
          </label>
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setEditingStation(null)}>
            Cancel
          </Button>
          <Button
            onClick={async () => {
              if (!editingStation || !accessToken || !activeOrganization || !editName.trim())
                return;
              try {
                await kitchenApi.updateStation(
                  accessToken,
                  activeOrganization.id,
                  editingStation.id,
                  {
                    name: editName.trim(),
                    station_type: editType,
                    is_default: editDefault,
                  },
                );
                setEditingStation(null);
                notify({ title: 'Kitchen station updated', variant: 'success' });
                await loadStations();
              } catch (err) {
                notify({
                  title: 'Update failed',
                  description: err instanceof Error ? err.message : 'Unable to update station.',
                  variant: 'error',
                });
              }
            }}
          >
            Save Changes
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(deletingStation)}
        onClose={() => setDeletingStation(null)}
        title={deletingStation ? `Remove ${deletingStation.name}?` : 'Remove station?'}
        description="This deactivates the station so new orders will no longer route to it. Historical ticket records are preserved."
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setDeletingStation(null)}>
            Keep Station
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = deletingStation;
              setDeletingStation(null);
              if (!target || !accessToken || !activeOrganization) return;
              try {
                await kitchenApi.deleteStation(accessToken, activeOrganization.id, target.id);
                notify({ title: 'Kitchen station removed', variant: 'info' });
                await loadStations();
              } catch (err) {
                notify({
                  title: 'Delete failed',
                  description: err instanceof Error ? err.message : 'Unable to remove station.',
                  variant: 'error',
                });
              }
            }}
          >
            Remove Station
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(routingStation)}
        onClose={() => setRoutingStation(null)}
        title={routingStation ? `Routing rules — ${routingStation.name}` : 'Routing rules'}
        description="Route menu categories or individual dishes to this station with a default prep time."
      >
        <Stack gap="md">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <Select
              label="Match By"
              value={routeTargetType}
              onChange={(e) => {
                setRouteTargetType(e.target.value as 'category' | 'product');
                setRouteTargetId('');
              }}
              options={[
                { value: 'category', label: 'Category' },
                { value: 'product', label: 'Dish / Product' },
              ]}
            />
            {(() => {
              const opts = routeTargetType === 'category' ? categoryOptions : productOptions;
              if (opts.length > 0) {
                return (
                  <div style={{ minWidth: 220, flex: '1 1 220px' }}>
                    <Select
                      label={routeTargetType === 'category' ? 'Category' : 'Dish / Product'}
                      value={routeTargetId}
                      onChange={(e) => setRouteTargetId(e.target.value)}
                      options={[
                        { value: '', label: 'Select target...' },
                        ...opts.map((o) => ({ value: o.id, label: o.label })),
                      ]}
                    />
                  </div>
                );
              }
              return (
                <Input
                  label="Target UUID"
                  placeholder="00000000-0000-..."
                  value={routeTargetId}
                  onChange={(e) => setRouteTargetId(e.target.value)}
                />
              );
            })()}
            <Input
              label="Prep Seconds"
              type="number"
              min={30}
              max={7200}
              value={routePrepSeconds}
              onChange={(e) => setRoutePrepSeconds(e.target.value)}
            />
            <Button
              onClick={async () => {
                if (!routingStation || !accessToken || !activeOrganization || !routeTargetId.trim())
                  return;
                try {
                  await kitchenApi.addStationRoute(
                    accessToken,
                    activeOrganization.id,
                    routingStation.id,
                    {
                      ...(routeTargetType === 'category'
                        ? { category_id: routeTargetId.trim() }
                        : { product_id: routeTargetId.trim() }),
                      default_prep_seconds: Number(routePrepSeconds) || 300,
                    },
                  );
                  setRouteTargetId('');
                  const res = await kitchenApi.listStationRoutes(
                    accessToken,
                    activeOrganization.id,
                    routingStation.id,
                  );
                  setRoutes(res.data ?? []);
                  notify({ title: 'Routing rule added', variant: 'success' });
                } catch (err) {
                  notify({
                    title: 'Route add failed',
                    description: err instanceof Error ? err.message : 'Invalid target UUID.',
                    variant: 'error',
                  });
                }
              }}
            >
              Add Route
            </Button>
          </div>
          {routes.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--muted-foreground)' }}>
              No explicit routes yet. Unrouted items go to the default station.
            </p>
          ) : (
            <Stack gap="sm">
              {routes.map((rt) => (
                <div
                  key={rt.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 10px',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                >
                  <span>
                    {rt.category_id
                      ? `Category: ${categoryOptions.find((o) => o.id === rt.category_id)?.label ?? rt.category_id}`
                      : `Dish: ${productOptions.find((o) => o.id === rt.product_id)?.label ?? rt.product_id}`}{' '}
                    · {rt.default_prep_seconds}s
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      if (!routingStation || !accessToken || !activeOrganization) return;
                      try {
                        await kitchenApi.deleteStationRoute(
                          accessToken,
                          activeOrganization.id,
                          routingStation.id,
                          rt.id,
                        );
                        setRoutes((prev) => prev.filter((item) => item.id !== rt.id));
                        notify({ title: 'Routing rule removed', variant: 'info' });
                      } catch (err) {
                        notify({
                          title: 'Remove failed',
                          description:
                            err instanceof Error ? err.message : 'Unable to remove routing rule.',
                          variant: 'error',
                        });
                      }
                    }}
                  >
                    Remove
                  </Button>
                </div>
              ))}
            </Stack>
          )}
        </Stack>
        <DialogFooter>
          <Button variant="outline" onClick={() => setRoutingStation(null)}>
            Close
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
