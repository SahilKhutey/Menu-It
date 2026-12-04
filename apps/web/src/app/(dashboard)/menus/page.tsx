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
  EmptyState,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { menuApi, type MenuDTO } from '@/services/menu-api';

export default function MenusStudioPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableRestaurants } = useActiveOrganization();
  const { notify } = useToast();

  const [restaurantId, setRestaurantId] = useState('');
  const [menus, setMenus] = useState<MenuDTO[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [menuType, setMenuType] = useState('GENERAL');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId && availableRestaurants.length > 0) {
      setRestaurantId(availableRestaurants[0].id);
    }
  }, [availableRestaurants, restaurantId]);

  const loadMenus = useCallback(async () => {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await menuApi.listMenus(accessToken, activeOrganization.id, restaurantId);
      setMenus(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load menus.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, restaurantId]);

  useEffect(() => {
    void loadMenus();
  }, [loadMenus]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setError(null);
    try {
      await menuApi.createMenu(accessToken, activeOrganization.id, restaurantId, {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        menu_type: menuType,
      });
      setName('');
      setSlug('');
      notify({ title: 'Menu created', variant: 'success' });
      await loadMenus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create menu.');
    }
  };

  const handlePublish = async (menuId: string) => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      const res = await menuApi.publishMenu(accessToken, activeOrganization.id, menuId);
      notify({
        title: `Published version v${res.data?.version_number ?? ''}`,
        variant: 'success',
      });
      await loadMenus();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to publish menu.';
      setError(message);
      notify({
        title: 'Publish failed',
        description: message,
        variant: 'error',
      });
    }
  };

  return (
    <PageContainer
      title="Menu Studio"
      description="Create, organize, schedule, and publish digital restaurant menus."
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to manage restaurant menus.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        {availableRestaurants.length > 0 && (
          <Card>
            <CardContent>
              <Select
                label="Active restaurant"
                value={restaurantId}
                onChange={(e) => setRestaurantId(e.target.value)}
                options={availableRestaurants.map((r) => ({ value: r.id, label: r.name }))}
              />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Create Menu</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate}>
              <Stack gap="md">
                <Input
                  label="Menu name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Main Restaurant Menu"
                  required
                />
                <Input
                  label="Slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="main-menu"
                  required
                />
                <Select
                  label="Menu type"
                  value={menuType}
                  onChange={(e) => setMenuType(e.target.value)}
                  options={[
                    { value: 'GENERAL', label: 'General' },
                    { value: 'BREAKFAST', label: 'Breakfast' },
                    { value: 'LUNCH', label: 'Lunch' },
                    { value: 'DINNER', label: 'Dinner' },
                    { value: 'DRINKS', label: 'Drinks' },
                    { value: 'SEASONAL', label: 'Seasonal' },
                  ]}
                />
                <div>
                  <Button type="submit" disabled={!accessToken || !restaurantId} loading={loading}>
                    Create menu
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>

        {menus.length === 0 ? (
          <EmptyState
            title="No menus yet"
            description="Create your first menu above to start adding categories and products."
          />
        ) : (
          <Stack gap="md">
            {menus.map((menu) => (
              <Card key={menu.id}>
                <CardHeader>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <CardTitle>{menu.name}</CardTitle>
                    <Badge variant={menu.status === 'ACTIVE' ? 'success' : 'outline'}>
                      {menu.status}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '12px',
                    }}
                  >
                    <span style={{ color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}>
                      /{menu.slug} · {menu.menu_type} · v{menu.version}
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <Link
                        href={`/menus/${menu.id}`}
                        className="secondary-button"
                        aria-label={`Open editor for ${menu.name}`}
                      >
                        Open Editor
                      </Link>
                      <Button
                        size="sm"
                        aria-label={`Publish menu ${menu.name}`}
                        onClick={() => handlePublish(menu.id)}
                      >
                        Publish
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
    </PageContainer>
  );
}
