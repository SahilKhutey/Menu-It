'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  EmptyState,
  Grid,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageContainer } from '@/components/shell';
import { useRestaurantScope } from '@/hooks/useRestaurantScope';
import { slugify } from '@/lib/format';
import { useToast } from '@/providers/ToastProvider';
import { menuApi, type MenuDTO } from '@/services/menu-api';

const MENU_TYPE_OPTIONS = [
  { value: 'GENERAL', label: 'General' },
  { value: 'BREAKFAST', label: 'Breakfast' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'DINNER', label: 'Dinner' },
  { value: 'DRINKS', label: 'Drinks' },
];

const STARTER_MENU_TEMPLATES = [
  {
    name: 'All-Day Dining',
    slug: 'all-day-dining',
    menuType: 'GENERAL',
    description: 'Signature starters, mains, breads, and desserts served all day.',
    isDefault: true,
  },
  {
    name: 'Breakfast & Brunch',
    slug: 'breakfast-brunch',
    menuType: 'BREAKFAST',
    description: 'Morning favorites, eggs, regional classics, and fresh coffee.',
    isDefault: false,
  },
  {
    name: 'Beverages & Bar',
    slug: 'beverages-bar',
    menuType: 'DRINKS',
    description: 'Craft mocktails, fresh juices, tea, coffee, and house coolers.',
    isDefault: false,
  },
  {
    name: 'Takeaway Specials',
    slug: 'takeaway-specials',
    menuType: 'LUNCH',
    description: 'Quick combos and travel-friendly meals for pickup and delivery.',
    isDefault: false,
  },
];

export default function MenusPage() {
  const { accessToken, activeOrganization, availableRestaurants, restaurantId, setRestaurantId } =
    useRestaurantScope();
  const { notify } = useToast();

  const [menus, setMenus] = useState<MenuDTO[]>([]);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [menuType, setMenuType] = useState('GENERAL');
  const [isDefault, setIsDefault] = useState(false);

  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editSlug, setEditSlug] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editMenuType, setEditMenuType] = useState('GENERAL');
  const [editDefault, setEditDefault] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MenuDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMenus = useCallback(async () => {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await menuApi.listMenus(accessToken, activeOrganization.id, restaurantId);
      setMenus(res.data ?? []);
    } catch (err) {
      setMenus([]);
      setError(err instanceof Error ? err.message : 'Unable to load menus.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, restaurantId]);

  useEffect(() => {
    setMenus([]);
    void loadMenus();
  }, [loadMenus]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !restaurantId) return;
    const cleanName = name.trim();
    const cleanSlug = (slug.trim() || slugify(cleanName)).toLowerCase();
    if (!cleanName || !cleanSlug) {
      setError('Menu name and slug are required.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await menuApi.createMenu(accessToken, activeOrganization.id, restaurantId, {
        name: cleanName,
        slug: cleanSlug,
        description: description.trim() || undefined,
        menu_type: menuType,
        is_default: isDefault,
      });
      setName('');
      setSlug('');
      setDescription('');
      setIsDefault(false);
      notify({ title: 'Menu created', variant: 'success' });
      await loadMenus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create menu.');
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (menu: MenuDTO) => {
    setEditingMenuId(menu.id);
    setEditName(menu.name);
    setEditSlug(menu.slug);
    setEditDescription(menu.description ?? '');
    setEditMenuType(menu.menu_type);
    setEditDefault(menu.is_default);
  };

  const handleSaveEdit = async (e: FormEvent, menuId: string) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      await menuApi.updateMenu(accessToken, activeOrganization.id, menuId, {
        name: editName.trim(),
        slug: (editSlug.trim() || slugify(editName)).toLowerCase(),
        description: editDescription.trim() || null,
        menu_type: editMenuType,
        is_default: editDefault,
      });
      setEditingMenuId(null);
      notify({ title: 'Menu updated', variant: 'success' });
      await loadMenus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update menu.');
    }
  };

  const handlePublish = async (menuId: string) => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      await menuApi.publishMenu(accessToken, activeOrganization.id, menuId);
      notify({ title: 'Menu snapshot published', variant: 'success' });
      await loadMenus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish menu.');
    }
  };

  const handleToggleStatus = async (menu: MenuDTO) => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      if (menu.status === 'ACTIVE') {
        await menuApi.archiveMenu(accessToken, activeOrganization.id, menu.id);
        notify({ title: 'Menu archived', variant: 'info' });
      } else {
        await menuApi.activateMenu(accessToken, activeOrganization.id, menu.id);
        notify({ title: 'Menu activated', variant: 'success' });
      }
      await loadMenus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update menu status.');
    }
  };

  const handleDuplicate = async (menu: MenuDTO) => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    const suffix = Date.now().toString(36).slice(-4);
    try {
      await menuApi.duplicateMenu(accessToken, activeOrganization.id, menu.id, {
        name: `${menu.name} (Copy)`,
        slug: `${menu.slug}-copy-${suffix}`,
      });
      notify({ title: 'Menu duplicated', variant: 'success' });
      await loadMenus();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to duplicate menu.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !accessToken || !activeOrganization) return;
    setError(null);
    try {
      await menuApi.deleteMenu(accessToken, activeOrganization.id, deleteTarget.id);
      setDeleteTarget(null);
      notify({ title: 'Menu deleted', variant: 'info' });
      await loadMenus();
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof Error ? err.message : 'Unable to delete menu.');
    }
  };

  return (
    <PageContainer
      title="Menus & Catalog Studio"
      description="Create, organize, duplicate, and publish restaurant menus with categories and dishes."
      actions={
        <Button
          variant="outline"
          loading={loading}
          disabled={!accessToken || !restaurantId}
          onClick={() => void loadMenus()}
        >
          Refresh
        </Button>
      }
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/menus">sign in</Link> to manage your restaurant menus.
          </Alert>
        )}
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

        {error && <Alert variant="destructive">{error}</Alert>}

        {accessToken && !restaurantId && !loading && (
          <EmptyState
            title="Create a restaurant first"
            description="Select or create a restaurant in your organization before adding menus."
            action={
              <Link href="/dashboard/organizations">
                <Button>Open Organizations</Button>
              </Link>
            }
          />
        )}

        <Card>
          <CardHeader>
            <CardTitle>Create Menu</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate}>
              <Stack gap="md">
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                    Quick-fill template:
                  </span>
                  {STARTER_MENU_TEMPLATES.map((tpl) => (
                    <Button
                      key={tpl.slug}
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setName(tpl.name);
                        setSlug(tpl.slug);
                        setMenuType(tpl.menuType);
                        setDescription(tpl.description);
                        setIsDefault(tpl.isDefault);
                      }}
                    >
                      {tpl.name}
                    </Button>
                  ))}
                </div>
                <Grid minColumnWidth="14rem" gap="md">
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
                    placeholder={name ? slugify(name) : 'main-menu'}
                  />
                  <Select
                    label="Menu type"
                    value={menuType}
                    onChange={(e) => setMenuType(e.target.value)}
                    options={MENU_TYPE_OPTIONS}
                  />
                </Grid>
                <Input
                  label="Description (optional)"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Served daily from 11:00 AM to 11:00 PM"
                />
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <Checkbox
                    label="Set as primary restaurant menu"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                  />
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
            description="Create your first menu above to start adding categories and dishes."
          />
        ) : (
          <Grid minColumnWidth="22rem" gap="md">
            {menus.map((menu) => (
              <Card key={menu.id}>
                <CardHeader>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <CardTitle>{menu.name}</CardTitle>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {menu.is_default && <Badge variant="primary">Default</Badge>}
                      <Badge variant={menu.status === 'ACTIVE' ? 'success' : 'default'}>
                        {menu.status}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {editingMenuId === menu.id ? (
                    <form onSubmit={(e) => handleSaveEdit(e, menu.id)}>
                      <Stack gap="sm">
                        <Input
                          label="Edit Menu Name"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          required
                        />
                        <Input
                          label="Edit Slug"
                          value={editSlug}
                          onChange={(e) => setEditSlug(e.target.value)}
                          required
                        />
                        <Select
                          label="Edit Type"
                          value={editMenuType}
                          onChange={(e) => setEditMenuType(e.target.value)}
                          options={MENU_TYPE_OPTIONS}
                        />
                        <Input
                          label="Edit Description"
                          value={editDescription}
                          onChange={(e) => setEditDescription(e.target.value)}
                        />
                        <Checkbox
                          label="Primary menu"
                          checked={editDefault}
                          onChange={(e) => setEditDefault(e.target.checked)}
                        />
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <Button type="submit" size="sm">
                            Save
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingMenuId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      </Stack>
                    </form>
                  ) : (
                    <Stack gap="sm">
                      <p className="page-subtitle" style={{ margin: 0 }}>
                        /{menu.slug} · {menu.menu_type} · v{menu.version}
                      </p>
                      {menu.description && (
                        <p style={{ margin: 0, fontSize: '0.875rem' }}>{menu.description}</p>
                      )}
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <Link
                          href={`/menus/${menu.id}`}
                          className="secondary-button"
                          aria-label={`Open editor for ${menu.name}`}
                        >
                          Edit Categories & Items
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          aria-label={`Publish menu ${menu.name}`}
                          onClick={() => handlePublish(menu.id)}
                        >
                          Publish Snapshot
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => startEdit(menu)}>
                          Edit Details
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleStatus(menu)}
                        >
                          {menu.status === 'ACTIVE' ? 'Archive' : 'Activate'}
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => handleDuplicate(menu)}>
                          Duplicate
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setDeleteTarget(menu)}>
                          Delete
                        </Button>
                      </div>
                    </Stack>
                  )}
                </CardContent>
              </Card>
            ))}
          </Grid>
        )}
      </Stack>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Menu"
        description={`Permanently delete "${deleteTarget?.name ?? ''}" and all of its categories and dishes?`}
        confirmLabel="Delete menu"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageContainer>
  );
}
