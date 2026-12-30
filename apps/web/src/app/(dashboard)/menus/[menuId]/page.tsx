'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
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
  Dialog,
  EmptyState,
  Grid,
  Input,
  Spinner,
  Stack,
  Textarea,
} from '@menu-it/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { ProductEditorCard } from '@/components/menus/ProductEditorCard';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { downloadTextFile, formatMinorPrice, resolveMediaUrl } from '@/lib/format';
import { useToast } from '@/providers/ToastProvider';
import {
  menuApi,
  type MenuCategoryDTO,
  type MenuDTO,
  type MenuProductDTO,
  type MenuVersionDTO,
} from '@/services/menu-api';

type DeleteState =
  { kind: 'category'; item: MenuCategoryDTO } | { kind: 'product'; item: MenuProductDTO } | null;

export default function MenuDetailEditorPage() {
  const { menuId } = useParams<{ menuId: string }>();
  const { accessToken } = useAuth();
  const { activeOrganization } = useActiveOrganization();
  const { notify } = useToast();

  const [menu, setMenu] = useState<MenuDTO | null>(null);
  const [categories, setCategories] = useState<MenuCategoryDTO[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [products, setProducts] = useState<MenuProductDTO[]>([]);
  const [versions, setVersions] = useState<MenuVersionDTO[]>([]);

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editCatName, setEditCatName] = useState('');
  const [editCatDesc, setEditCatDesc] = useState('');
  const [editCatVisible, setEditCatVisible] = useState(true);

  const [editorMode, setEditorMode] = useState<'closed' | 'create' | 'edit'>('closed');
  const [editingProduct, setEditingProduct] = useState<MenuProductDTO | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DeleteState>(null);
  const [rollbackVersion, setRollbackVersion] = useState<MenuVersionDTO | null>(null);
  const [previewSnapshot, setPreviewSnapshot] = useState<Record<string, unknown> | null>(null);
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!accessToken || !activeOrganization) return;
    setLoading(true);
    setError(null);
    try {
      const [menuRes, catRes, verRes] = await Promise.all([
        menuApi.getMenu(accessToken, activeOrganization.id, menuId),
        menuApi.listCategories(accessToken, activeOrganization.id, menuId),
        menuApi.listVersions(accessToken, activeOrganization.id, menuId),
      ]);
      setMenu(menuRes.data ?? null);
      const cats = catRes.data ?? [];
      setCategories(cats);
      setVersions(verRes.data ?? []);
      setSelectedCategoryId((current) => {
        if (current && cats.some((c) => c.id === current)) return current;
        return cats[0]?.id ?? null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load menu details.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, menuId]);

  const loadProducts = useCallback(
    async (categoryId: string) => {
      if (!accessToken || !activeOrganization) return;
      try {
        const res = await menuApi.listProducts(accessToken, activeOrganization.id, categoryId);
        setProducts(res.data ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load menu items.');
      }
    },
    [accessToken, activeOrganization],
  );

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    if (selectedCategoryId) {
      void loadProducts(selectedCategoryId);
    } else {
      setProducts([]);
    }
  }, [selectedCategoryId, loadProducts]);

  const handleCreateCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !catName.trim()) return;
    setError(null);
    try {
      const res = await menuApi.createCategory(accessToken, activeOrganization.id, menuId, {
        name: catName.trim(),
        description: catDesc.trim() || undefined,
        display_order: categories.length,
      });
      setCatName('');
      setCatDesc('');
      notify({ title: 'Category created', variant: 'success' });
      await loadOverview();
      if (res.data?.id) setSelectedCategoryId(res.data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create category.');
    }
  };

  const handleSaveCategory = async (e: FormEvent, categoryId: string) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !editCatName.trim()) return;
    setError(null);
    try {
      await menuApi.updateCategory(accessToken, activeOrganization.id, categoryId, {
        name: editCatName.trim(),
        description: editCatDesc.trim() || null,
        is_visible: editCatVisible,
      });
      setEditingCatId(null);
      notify({ title: 'Category updated', variant: 'success' });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update category.');
    }
  };

  const handleMoveCategory = async (index: number, delta: -1 | 1) => {
    if (!accessToken || !activeOrganization) return;
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIdx, 0, moved);
    const items = reordered.map((cat, idx) => ({ id: cat.id, display_order: idx }));
    setError(null);
    try {
      const res = await menuApi.reorderCategories(
        accessToken,
        activeOrganization.id,
        menuId,
        items,
      );
      setCategories(res.data ?? reordered);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder categories.');
    }
  };

  const handleMoveProduct = async (index: number, delta: -1 | 1) => {
    if (!accessToken || !activeOrganization || !selectedCategoryId) return;
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= products.length) return;
    const reordered = [...products];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(swapIdx, 0, moved);
    const items = reordered.map((prod, idx) => ({ id: prod.id, display_order: idx }));
    setError(null);
    try {
      const res = await menuApi.reorderProducts(
        accessToken,
        activeOrganization.id,
        selectedCategoryId,
        items,
      );
      setProducts(res.data ?? reordered);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder dishes.');
    }
  };

  const handleToggleAvailability = async (prod: MenuProductDTO) => {
    if (!accessToken || !activeOrganization || !selectedCategoryId) return;
    const nextStatus = prod.manual_availability === 'AVAILABLE' ? 'OUT_OF_STOCK' : 'AVAILABLE';
    setError(null);
    try {
      await menuApi.updateProductAvailability(
        accessToken,
        activeOrganization.id,
        prod.id,
        nextStatus,
      );
      notify({
        title:
          nextStatus === 'AVAILABLE'
            ? `${prod.name} is now available`
            : `${prod.name} marked out of stock`,
        variant: 'info',
      });
      await loadProducts(selectedCategoryId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update item availability.');
    }
  };

  const handleDuplicateProduct = async (prod: MenuProductDTO) => {
    if (!accessToken || !activeOrganization || !selectedCategoryId) return;
    setError(null);
    try {
      await menuApi.duplicateProduct(accessToken, activeOrganization.id, prod.id, {
        name: `${prod.name} (Copy)`,
      });
      notify({ title: 'Item duplicated', variant: 'success' });
      await loadProducts(selectedCategoryId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to duplicate dish.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !accessToken || !activeOrganization) return;
    setError(null);
    try {
      if (deleteTarget.kind === 'category') {
        await menuApi.deleteCategory(accessToken, activeOrganization.id, deleteTarget.item.id);
        notify({ title: 'Category deleted', variant: 'info' });
        setDeleteTarget(null);
        await loadOverview();
      } else {
        await menuApi.deleteProduct(accessToken, activeOrganization.id, deleteTarget.item.id);
        notify({ title: 'Item deleted', variant: 'info' });
        setDeleteTarget(null);
        if (selectedCategoryId) await loadProducts(selectedCategoryId);
      }
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const handlePublish = async () => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      const res = await menuApi.publishMenu(accessToken, activeOrganization.id, menuId);
      notify({
        title: `Published menu version v${res.data?.version_number ?? ''}`,
        variant: 'success',
      });
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish menu.');
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackVersion || !accessToken || !activeOrganization) return;
    setError(null);
    try {
      await menuApi.rollbackMenu(accessToken, activeOrganization.id, menuId, rollbackVersion.id);
      notify({
        title: `Rolled back to version v${rollbackVersion.version_number}`,
        variant: 'success',
      });
      setRollbackVersion(null);
      await loadOverview();
      if (selectedCategoryId) await loadProducts(selectedCategoryId);
    } catch (err) {
      setRollbackVersion(null);
      setError(err instanceof Error ? err.message : 'Unable to rollback menu version.');
    }
  };

  const handleImportCsv = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !csvText.trim()) return;
    setError(null);
    try {
      const res = await menuApi.importCsv(accessToken, activeOrganization.id, menuId, csvText);
      notify({
        title: `CSV Import: ${res.data?.valid_rows ?? 0} rows imported (${res.data?.invalid_rows ?? 0} invalid)`,
        variant: (res.data?.invalid_rows ?? 0) > 0 ? 'warning' : 'success',
      });
      setCsvText('');
      await loadOverview();
      if (selectedCategoryId) await loadProducts(selectedCategoryId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to import CSV.');
    }
  };

  const handleExportCsv = async () => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      const csv = await menuApi.exportCsv(accessToken, activeOrganization.id, menuId);
      downloadTextFile(`${menu?.slug ?? 'menu'}-export.csv`, csv, 'text/csv;charset=utf-8');
      notify({ title: 'Menu CSV downloaded', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export CSV.');
    }
  };

  const handleOpenPreview = async () => {
    if (!accessToken || !activeOrganization) return;
    setError(null);
    try {
      const res = await menuApi.previewMenu(accessToken, activeOrganization.id, menuId);
      setPreviewSnapshot(res.data ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build draft preview.');
    }
  };

  const activeCategory = categories.find((c) => c.id === selectedCategoryId) ?? null;

  return (
    <PageContainer
      title={menu ? `Menu Editor: ${menu.name}` : 'Menu Editor'}
      description={
        menu
          ? `/${menu.slug} · ${menu.menu_type} · ${menu.status} · Version ${menu.version}`
          : 'Manage categories, dishes, dietary attributes, availability, and published snapshots.'
      }
    >
      <Stack gap="lg">
        <div
          style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
        >
          <Link href="/menus" className="secondary-button">
            Back to Menus
          </Link>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              variant="outline"
              loading={loading}
              disabled={!accessToken || !activeOrganization}
              onClick={() => void loadOverview()}
            >
              Refresh
            </Button>
            <Button variant="outline" onClick={handleOpenPreview}>
              Preview Draft
            </Button>
            <Button variant="outline" onClick={handleExportCsv}>
              Export CSV
            </Button>
            <Button onClick={handlePublish}>Publish Menu Version</Button>
          </div>
        </div>

        {!accessToken && (
          <Alert variant="info">
            Please <Link href={`/login?next=/menus/${menuId}`}>sign in</Link> to edit this menu.
          </Alert>
        )}
        {loading && !menu && (
          <Card>
            <CardContent style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 20 }}>
              <Spinner />
              <span>Loading menu details...</span>
            </CardContent>
          </Card>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        <Grid minColumnWidth="24rem" gap="lg">
          <Card>
            <CardHeader>
              <CardTitle>Categories ({categories.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Stack gap="md">
                <form onSubmit={handleCreateCategory} style={{ display: 'grid', gap: '8px' }}>
                  <Input
                    label="New Category Name"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Chef Signatures"
                    required
                  />
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                    <Input
                      label="Description (optional)"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="Seasonal specialties prepared fresh"
                    />
                    <Button type="submit">Add Category</Button>
                  </div>
                </form>

                {categories.length === 0 ? (
                  <EmptyState
                    title="No categories yet"
                    description="Create a category such as Starters, Mains, or Beverages."
                  />
                ) : (
                  <Stack gap="sm">
                    {categories.map((cat, idx) => (
                      <div
                        key={cat.id}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border:
                            selectedCategoryId === cat.id
                              ? '2px solid var(--color-primary-500, #2563eb)'
                              : '1px solid var(--border-color, #e5e7eb)',
                          background: 'var(--bg-surface, #fff)',
                        }}
                      >
                        {editingCatId === cat.id ? (
                          <form
                            onSubmit={(e) => handleSaveCategory(e, cat.id)}
                            style={{ display: 'grid', gap: '8px' }}
                          >
                            <Input
                              label="Category Name"
                              value={editCatName}
                              onChange={(e) => setEditCatName(e.target.value)}
                              required
                            />
                            <Input
                              label="Description"
                              value={editCatDesc}
                              onChange={(e) => setEditCatDesc(e.target.value)}
                            />
                            <Checkbox
                              label="Visible on customer menu"
                              checked={editCatVisible}
                              onChange={(e) => setEditCatVisible(e.target.checked)}
                            />
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <Button type="submit" size="sm">
                                Save
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingCatId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          </form>
                        ) : (
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '8px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCategoryId(cat.id);
                                setEditorMode('closed');
                                setEditingProduct(null);
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                padding: 0,
                                textAlign: 'left',
                                cursor: 'pointer',
                                fontWeight: selectedCategoryId === cat.id ? 700 : 500,
                              }}
                            >
                              {cat.name}{' '}
                              {!cat.is_visible && <Badge variant="default">Hidden</Badge>}
                            </button>
                            <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={`Move ${cat.name} up`}
                                disabled={idx === 0}
                                onClick={() => handleMoveCategory(idx, -1)}
                              >
                                Up
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={`Move ${cat.name} down`}
                                disabled={idx === categories.length - 1}
                                onClick={() => handleMoveCategory(idx, 1)}
                              >
                                Down
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingCatId(cat.id);
                                  setEditCatName(cat.name);
                                  setEditCatDesc(cat.description ?? '');
                                  setEditCatVisible(cat.is_visible);
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setDeleteTarget({ kind: 'category', item: cat })}
                              >
                                Delete
                              </Button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </Stack>
                )}
              </Stack>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <CardTitle>
                  {activeCategory ? `Dishes: ${activeCategory.name}` : 'Dishes'}
                </CardTitle>
                {selectedCategoryId && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingProduct(null);
                      setEditorMode('create');
                    }}
                  >
                    + Add Item
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {!selectedCategoryId ? (
                <EmptyState
                  title="Select or create a category"
                  description="Choose a category on the left to add and edit dishes."
                />
              ) : products.length === 0 ? (
                <EmptyState
                  title="No dishes in this category"
                  description="Click + Add Item to add your first food or drink item."
                />
              ) : (
                <Stack gap="sm">
                  {products.map((prod, idx) => (
                    <div
                      key={prod.id}
                      style={{
                        border: '1px solid var(--border-color, #e5e7eb)',
                        borderRadius: '8px',
                        padding: '12px',
                        display: 'grid',
                        gap: '8px',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                          {resolveMediaUrl(prod.thumbnail_url ?? prod.image_url) && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={resolveMediaUrl(prod.thumbnail_url ?? prod.image_url)!}
                              alt={prod.alt_text ?? prod.name}
                              style={{
                                width: '56px',
                                height: '56px',
                                objectFit: 'cover',
                                borderRadius: '6px',
                                flexShrink: 0,
                                border: '1px solid var(--border-color, #e5e7eb)',
                              }}
                            />
                          )}
                          <div>
                            <div
                              style={{
                                display: 'flex',
                                gap: '8px',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                              }}
                            >
                              <strong>{prod.name}</strong>
                              <span>
                                {formatMinorPrice(prod.base_price_minor, prod.currency_code)}
                              </span>
                              {prod.is_featured && <Badge variant="primary">Featured</Badge>}
                              <Badge
                                variant={
                                  prod.manual_availability === 'AVAILABLE' ? 'success' : 'warning'
                                }
                              >
                                {prod.manual_availability}
                              </Badge>
                            </div>
                            {prod.short_description && (
                              <p className="page-subtitle" style={{ margin: '4px 0 0' }}>
                                {prod.short_description}
                              </p>
                            )}
                            {(prod.dietary_attributes.length > 0 || prod.allergens.length > 0) && (
                              <div
                                style={{
                                  display: 'flex',
                                  gap: '6px',
                                  flexWrap: 'wrap',
                                  marginTop: '6px',
                                }}
                              >
                                {prod.dietary_attributes.map((tag) => (
                                  <Badge key={tag} variant="outline">
                                    {tag}
                                  </Badge>
                                ))}
                                {prod.allergens.map((alg) => (
                                  <Badge key={alg.allergen_code} variant="warning">
                                    Allergen: {alg.allergen_code}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={idx === 0}
                            onClick={() => handleMoveProduct(idx, -1)}
                          >
                            Up
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={idx === products.length - 1}
                            onClick={() => handleMoveProduct(idx, 1)}
                          >
                            Down
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleAvailability(prod)}
                          >
                            {prod.manual_availability === 'AVAILABLE'
                              ? 'Mark Out'
                              : 'Mark Available'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditingProduct(prod);
                              setEditorMode('edit');
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDuplicateProduct(prod)}
                          >
                            Duplicate
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDeleteTarget({ kind: 'product', item: prod })}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>
        </Grid>

        {editorMode !== 'closed' && selectedCategoryId && accessToken && activeOrganization && (
          <ProductEditorCard
            token={accessToken}
            organizationId={activeOrganization.id}
            categoryId={selectedCategoryId}
            product={editingProduct}
            onSaved={async () => {
              setEditorMode('closed');
              setEditingProduct(null);
              notify({ title: 'Menu item saved', variant: 'success' });
              await loadProducts(selectedCategoryId);
            }}
            onCancel={() => {
              setEditorMode('closed');
              setEditingProduct(null);
            }}
          />
        )}

        <Grid minColumnWidth="24rem" gap="lg">
          <Card>
            <CardHeader>
              <CardTitle>Published Snapshots & Rollback ({versions.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {versions.length === 0 ? (
                <EmptyState
                  title="No published snapshots yet"
                  description="Click Publish Menu Version above to publish your first snapshot."
                />
              ) : (
                <Stack gap="sm">
                  {versions.map((ver) => (
                    <div
                      key={ver.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 12px',
                        border: '1px solid var(--border-color, #e5e7eb)',
                        borderRadius: '8px',
                      }}
                    >
                      <div>
                        <strong>Version v{ver.version_number}</strong>
                        <p className="page-subtitle" style={{ margin: 0 }}>
                          Hash {(ver.snapshot_hash ?? '').slice(0, 12)}
                          {menu?.published_version_id === ver.id ? ' · Current Live' : ''}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={menu?.published_version_id === ver.id}
                        onClick={() => setRollbackVersion(ver)}
                      >
                        Rollback
                      </Button>
                    </div>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <CardTitle>Bulk CSV Import</CardTitle>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const sample = [
                      'category,name,slug,price_minor,currency,dietary',
                      'Starters,Paneer Tikka,paneer-tikka,26000,INR,VEGETARIAN',
                      'Mains,Veg Biryani,veg-biryani,29000,INR,VEGETARIAN',
                      'Beverages,Fresh Lime Soda,fresh-lime-soda,9000,INR,VEGAN',
                    ].join('\n');
                    downloadTextFile('menu-it-sample-import.csv', sample, 'text/csv;charset=utf-8');
                  }}
                >
                  Download Template
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleImportCsv} style={{ display: 'grid', gap: '10px' }}>
                <label style={{ display: 'grid', gap: '4px', fontSize: '0.875rem' }}>
                  <span>Upload CSV file (optional, max 1 MB)</span>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 1_048_576) {
                        setError('CSV file must be smaller than 1 MB.');
                        e.target.value = '';
                        return;
                      }
                      setError(null);
                      const content = await file.text();
                      setCsvText(content);
                      notify({
                        title: `Loaded ${file.name}`,
                        description: 'Review rows below and click Run CSV Import.',
                        variant: 'info',
                      });
                    }}
                  />
                </label>
                <Textarea
                  label="Paste CSV rows (category,name,slug,price_minor,currency,dietary)"
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={
                    'category,name,slug,price_minor,currency,dietary\nMains,Veg Biryani,veg-biryani,29000,INR,VEGETARIAN'
                  }
                />
                <div>
                  <Button type="submit" disabled={!csvText.trim()}>
                    Run CSV Import
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </Grid>
      </Stack>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === 'category' ? 'Delete Category' : 'Delete Menu Item'}
        description={
          deleteTarget?.kind === 'category'
            ? `Delete "${deleteTarget.item.name}" and all dishes inside it?`
            : `Permanently delete "${deleteTarget?.item.name ?? ''}"?`
        }
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(rollbackVersion)}
        title="Restore Previous Menu Version"
        description={`Publish version v${rollbackVersion?.version_number ?? ''} as the live menu snapshot?`}
        confirmLabel="Restore version"
        onConfirm={handleConfirmRollback}
        onCancel={() => setRollbackVersion(null)}
      />

      <Dialog
        open={Boolean(previewSnapshot)}
        title={`Draft Snapshot Preview — ${menu?.name ?? 'Menu'}`}
        description="Preview of visible categories, available dishes, images, and pricing prior to publishing."
        onClose={() => setPreviewSnapshot(null)}
      >
        <div style={{ display: 'grid', gap: '12px', maxHeight: '60vh', overflowY: 'auto' }}>
          {(
            (previewSnapshot?.categories as Array<{
              id: string;
              name: string;
              products: Array<{
                id: string;
                name: string;
                base_price_minor: number;
                currency_code: string;
                short_description?: string | null;
                image_url?: string | null;
                available?: boolean;
              }>;
            }>) ?? []
          ).map((cat) => (
            <div key={cat.id} style={{ display: 'grid', gap: '8px' }}>
              <h4 style={{ margin: 0 }}>{cat.name}</h4>
              {cat.products.map((prod) => (
                <div
                  key={prod.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color, #e5e7eb)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {resolveMediaUrl(prod.image_url) && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={resolveMediaUrl(prod.image_url)!}
                        alt={prod.name}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        style={{
                          width: '40px',
                          height: '40px',
                          objectFit: 'cover',
                          borderRadius: '4px',
                        }}
                      />
                    )}
                    <div>
                      <strong>{prod.name}</strong>
                      {prod.short_description && (
                        <p className="page-subtitle" style={{ margin: 0, fontSize: '0.75rem' }}>
                          {prod.short_description}
                        </p>
                      )}
                    </div>
                  </div>
                  <span>{formatMinorPrice(prod.base_price_minor, prod.currency_code)}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Dialog>
    </PageContainer>
  );
}
