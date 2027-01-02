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
  Input,
  Select,
  Spinner,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { formatMinorPrice, resolveMediaUrl } from '@/lib/format';
import { useToast } from '@/providers/ToastProvider';
import {
  menuApi,
  type MenuCategoryDTO,
  type MenuDTO,
  type MenuProductDTO,
} from '@/services/menu-api';

interface CatalogRow {
  menu: MenuDTO;
  category: MenuCategoryDTO;
  product: MenuProductDTO;
}

export default function ProductsModulePage() {
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const authStatus = auth?.status;
  const accessToken = auth?.accessToken ?? '';
  const hasAuthProvider = Boolean(auth);
  const organizationId = orgCtx?.activeOrganization?.id ?? '';
  const availableRestaurants = orgCtx?.availableRestaurants ?? [];
  const restaurantId = orgCtx?.selectedRestaurantId || orgCtx?.availableRestaurants?.[0]?.id || '';

  const [menus, setMenus] = useState<MenuDTO[]>([]);
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [menuFilter, setMenuFilter] = useState('ALL');
  const [availabilityFilter, setAvailabilityFilter] = useState('ALL');
  const [loading, setLoading] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCatalog = useCallback(async () => {
    if (!restaurantId) return;
    if (hasAuthProvider && (authStatus === 'loading' || !accessToken)) return;
    if (orgCtx && !organizationId) return;

    setLoading(true);
    setError(null);
    try {
      const menusRes = await menuApi.listMenus(accessToken, organizationId, restaurantId);
      const loadedMenus = menusRes.data ?? [];
      setMenus(loadedMenus);

      const warnings: string[] = [];
      const categoryGroups = await Promise.all(
        loadedMenus.map(async (menu) => {
          const catRes = await menuApi
            .listCategories(accessToken, organizationId, menu.id)
            .catch(() => {
              warnings.push(`categories for "${menu.name}"`);
              return { data: [] as MenuCategoryDTO[] };
            });
          return { menu, categories: catRes.data ?? [] };
        }),
      );

      const productGroups = await Promise.all(
        categoryGroups.flatMap(({ menu, categories }) =>
          categories.map(async (category) => {
            const prodRes = await menuApi
              .listProducts(accessToken, organizationId, category.id)
              .catch(() => {
                warnings.push(`dishes in "${category.name}"`);
                return { data: [] as MenuProductDTO[] };
              });
            return (prodRes.data ?? []).map((product) => ({
              menu,
              category,
              product,
            }));
          }),
        ),
      );

      setRows(productGroups.flat());
      if (warnings.length > 0) {
        setError(`Some catalog sections failed to load: ${warnings.slice(0, 3).join(', ')}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load product catalog.');
    } finally {
      setLoading(false);
    }
  }, [restaurantId, organizationId, accessToken, authStatus, hasAuthProvider, orgCtx]);

  useEffect(() => {
    setMenus([]);
    setRows([]);
    void loadCatalog();
  }, [loadCatalog]);

  const handleToggleAvailability = async (entry: CatalogRow) => {
    if (togglingId) return;
    if (hasAuthProvider && !accessToken) return;
    const nextAvailability =
      entry.product.manual_availability === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE';
    setTogglingId(entry.product.id);
    setError(null);
    try {
      const updated = await menuApi.updateProductAvailability(
        accessToken,
        organizationId,
        entry.product.id,
        nextAvailability,
      );
      if (updated.data) {
        setRows((prev) =>
          prev.map((row) =>
            row.product.id === entry.product.id ? { ...row, product: updated.data! } : row,
          ),
        );
        notify({
          title:
            nextAvailability === 'AVAILABLE'
              ? `${entry.product.name} marked available`
              : `${entry.product.name} marked out of stock`,
          variant: 'success',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update dish availability.');
    } finally {
      setTogglingId(null);
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter(({ menu, category, product }) => {
      if (menuFilter !== 'ALL' && menu.id !== menuFilter) return false;
      const isAvail = product.manual_availability === 'AVAILABLE';
      if (availabilityFilter === 'AVAILABLE' && !isAvail) return false;
      if (availabilityFilter === 'OUT_OF_STOCK' && isAvail) return false;
      if (!q) return true;
      const haystack = [
        product.name,
        product.short_description ?? '',
        product.sku ?? '',
        menu.name,
        category.name,
        ...(product.dietary_attributes ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rows, searchQuery, menuFilter, availabilityFilter]);

  const availableCount = rows.filter((r) => r.product.manual_availability === 'AVAILABLE').length;
  const outOfStockCount = rows.length - availableCount;

  const isUnauthenticated = hasAuthProvider && authStatus === 'unauthenticated' && !accessToken;

  return (
    <PageContainer
      title="Products & Availability Catalog"
      description="Search items across menus, monitor pricing and dietary tags, and toggle real-time item availability."
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant="outline"
            loading={loading}
            disabled={!restaurantId || isUnauthenticated}
            onClick={() => void loadCatalog()}
          >
            Refresh
          </Button>
          <Link href="/menus">
            <Button>Open Menu Studio</Button>
          </Link>
          <Link href="/publishing">
            <Button variant="outline">Publishing Center</Button>
          </Link>
        </div>
      }
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}

        {isUnauthenticated ? (
          <EmptyState
            title="Sign in to view your restaurant catalog"
            description="Sign in with a restaurant owner or manager account to browse dishes and update availability across menus."
            action={
              <Link href="/login?next=/products">
                <Button>Sign In</Button>
              </Link>
            }
          />
        ) : !restaurantId && !loading ? (
          <EmptyState
            title="Select or create a restaurant"
            description="Create an organization and restaurant first to manage menus and dishes."
            action={
              <Link href="/dashboard/organizations">
                <Button>Open Organizations</Button>
              </Link>
            }
          />
        ) : (
          <>
            <Grid minColumnWidth="200px" gap="md">
              <Card>
                <CardHeader>
                  <CardTitle>Total Dishes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }} data-testid="total-dishes">
                    {rows.length}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Available Now</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{availableCount}</div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Out of Stock</CardTitle>
                </CardHeader>
                <CardContent>
                  <div style={{ fontSize: '1.5rem', fontWeight: 700 }}>{outOfStockCount}</div>
                </CardContent>
              </Card>
            </Grid>

            <Card>
              <CardHeader>
                <CardTitle>Filter Catalog</CardTitle>
              </CardHeader>
              <CardContent>
                <Grid minColumnWidth="200px" gap="md">
                  {availableRestaurants.length > 1 && orgCtx && (
                    <Select
                      label="Restaurant"
                      value={restaurantId}
                      onChange={(e) => orgCtx.setSelectedRestaurantId(e.target.value)}
                      options={availableRestaurants.map((r) => ({ value: r.id, label: r.name }))}
                    />
                  )}
                  <Input
                    label="Search products"
                    placeholder="Search dish, menu, category, SKU, or tag..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <Select
                    label="Menu filter"
                    value={menuFilter}
                    onChange={(e) => setMenuFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Menus' },
                      ...menus.map((m) => ({ value: m.id, label: m.name })),
                    ]}
                  />
                  <Select
                    label="Availability filter"
                    value={availabilityFilter}
                    onChange={(e) => setAvailabilityFilter(e.target.value)}
                    options={[
                      { value: 'ALL', label: 'All Statuses' },
                      { value: 'AVAILABLE', label: 'Available Only' },
                      { value: 'OUT_OF_STOCK', label: 'Out of Stock Only' },
                    ]}
                  />
                </Grid>
              </CardContent>
            </Card>

            {loading ? (
              <Card>
                <CardContent
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 24 }}
                >
                  <Spinner />
                  <span>Loading menus and dishes...</span>
                </CardContent>
              </Card>
            ) : filteredRows.length === 0 ? (
              <EmptyState
                title={rows.length === 0 ? 'No dishes created yet' : 'No matching dishes found'}
                description={
                  rows.length === 0
                    ? 'Open Menu Studio to create a menu, add categories, and add your first dish.'
                    : 'Clear or adjust your search and availability filters.'
                }
                action={
                  <Link href="/menus">
                    <Button>Go to Menus</Button>
                  </Link>
                }
              />
            ) : (
              <Stack gap="sm">
                {filteredRows.map(({ menu, category, product }) => {
                  const isAvailable = product.manual_availability === 'AVAILABLE';
                  const thumbUrl = resolveMediaUrl(product.thumbnail_url || product.image_url);
                  return (
                    <Card key={product.id}>
                      <CardContent
                        style={{
                          padding: 16,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 16,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 240 }}
                        >
                          {thumbUrl && (
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={thumbUrl}
                                alt={product.alt_text || product.name}
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                style={{
                                  width: 52,
                                  height: 52,
                                  objectFit: 'cover',
                                  borderRadius: 8,
                                  border: '1px solid var(--border)',
                                }}
                              />
                            </>
                          )}
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '1rem' }}>{product.name}</div>
                            <div
                              style={{
                                fontSize: 'var(--text-sm)',
                                color: 'var(--muted-foreground)',
                              }}
                            >
                              {menu.name} · {category.name} ·{' '}
                              {formatMinorPrice(product.base_price_minor, product.currency_code)}
                            </div>
                            <div
                              style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}
                            >
                              <Badge variant={isAvailable ? 'success' : 'destructive'}>
                                {product.manual_availability}
                              </Badge>
                              {(product.dietary_attributes ?? []).map((tag) => (
                                <Badge key={tag} variant="outline">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                          <Button
                            variant={isAvailable ? 'outline' : 'primary'}
                            loading={togglingId === product.id}
                            aria-label={
                              isAvailable
                                ? `Mark ${product.name} out of stock`
                                : `Mark ${product.name} available`
                            }
                            onClick={() =>
                              void handleToggleAvailability({ menu, category, product })
                            }
                          >
                            {isAvailable ? 'Mark Out' : 'Mark Available'}
                          </Button>
                          <Link href={`/menus/${menu.id}`}>
                            <Button variant="secondary">Edit in Menu</Button>
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </Stack>
            )}
          </>
        )}
      </Stack>
    </PageContainer>
  );
}
