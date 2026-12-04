'use client';

import { useCallback, useEffect, useState, type FormEvent, use } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Stack,
  Textarea,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useActiveOrganization } from '@/hooks/useActiveOrganization';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  menuApi,
  type MenuCategoryDTO,
  type MenuProductDTO,
  type MenuVersionDTO,
} from '@/services/menu-api';

export default function MenuEditorPage(props: { params: Promise<{ menuId: string }> }) {
  const params = use(props.params);
  const { accessToken } = useAuth();
  const { activeOrganization } = useActiveOrganization();
  const { notify } = useToast();

  const [categories, setCategories] = useState<MenuCategoryDTO[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [products, setProducts] = useState<MenuProductDTO[]>([]);
  const [versions, setVersions] = useState<MenuVersionDTO[]>([]);

  const [catName, setCatName] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodSlug, setProdSlug] = useState('');
  const [prodPriceMinor, setProdPriceMinor] = useState('24900');
  const [csvText, setCsvText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadEditor = useCallback(async () => {
    if (!accessToken || !activeOrganization) return;
    try {
      const [catRes, verRes] = await Promise.all([
        menuApi.listCategories(accessToken, activeOrganization.id, params.menuId),
        menuApi.listVersions(accessToken, activeOrganization.id, params.menuId),
      ]);
      const list = catRes.data ?? [];
      setCategories(list);
      setVersions(verRes.data ?? []);
      if (!selectedCategoryId && list.length > 0) {
        setSelectedCategoryId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load menu editor.');
    }
  }, [accessToken, activeOrganization, params.menuId, selectedCategoryId]);

  useEffect(() => {
    void loadEditor();
  }, [loadEditor]);

  useEffect(() => {
    if (!accessToken || !activeOrganization || !selectedCategoryId) {
      setProducts([]);
      return;
    }
    menuApi
      .listProducts(accessToken, activeOrganization.id, selectedCategoryId)
      .then((res) => setProducts(res.data ?? []))
      .catch(() => setProducts([]));
  }, [accessToken, activeOrganization, selectedCategoryId]);

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !catName.trim()) return;
    const res = await menuApi.createCategory(accessToken, activeOrganization.id, params.menuId, {
      name: catName.trim(),
      display_order: categories.length,
    });
    setCatName('');
    if (res.data) setSelectedCategoryId(res.data.id);
    notify({ title: 'Category added', variant: 'success' });
    await loadEditor();
  };

  const handleAddProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !selectedCategoryId) return;
    await menuApi.createProduct(accessToken, activeOrganization.id, selectedCategoryId, {
      name: prodName.trim(),
      slug: prodSlug.trim().toLowerCase(),
      base_price_minor: Number.parseInt(prodPriceMinor, 10) || 0,
      currency_code: 'INR',
    });
    setProdName('');
    setProdSlug('');
    notify({ title: 'Product added', variant: 'success' });
    const res = await menuApi.listProducts(accessToken, activeOrganization.id, selectedCategoryId);
    setProducts(res.data ?? []);
  };

  const handleToggleAvailability = async (product: MenuProductDTO) => {
    if (!accessToken || !activeOrganization) return;
    const next = product.manual_availability === 'AVAILABLE' ? 'SOLD_OUT' : 'AVAILABLE';
    await menuApi.updateProductAvailability(accessToken, activeOrganization.id, product.id, next);
    if (selectedCategoryId) {
      const res = await menuApi.listProducts(
        accessToken,
        activeOrganization.id,
        selectedCategoryId,
      );
      setProducts(res.data ?? []);
    }
  };

  const handleImportCsv = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !csvText.trim()) return;
    const res = await menuApi.importCsv(accessToken, activeOrganization.id, params.menuId, csvText);
    notify({
      title: `CSV validated: ${res.data?.valid_rows ?? 0} valid, ${res.data?.invalid_rows ?? 0} invalid`,
      variant: 'info',
    });
  };

  return (
    <PageContainer
      title="Menu Editor"
      description={`Manage categories, products, availability, CSV imports, and versions for ${params.menuId}.`}
      breadcrumbs={[{ label: 'Menu Studio', href: '/menus' }, { label: 'Editor' }]}
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Categories ({categories.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {categories.map((cat) => (
                  <Button
                    key={cat.id}
                    size="sm"
                    variant={selectedCategoryId === cat.id ? 'primary' : 'outline'}
                    onClick={() => setSelectedCategoryId(cat.id)}
                  >
                    {cat.name}
                  </Button>
                ))}
              </div>
              <form
                onSubmit={handleAddCategory}
                style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}
              >
                <div style={{ flex: 1 }}>
                  <Input
                    label="New category"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Starters"
                    required
                  />
                </div>
                <Button type="submit">Add category</Button>
              </form>
            </Stack>
          </CardContent>
        </Card>

        {selectedCategoryId && (
          <Card>
            <CardHeader>
              <CardTitle>Products ({products.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Stack gap="md">
                <form onSubmit={handleAddProduct}>
                  <Stack gap="sm">
                    <Input
                      label="Product name"
                      value={prodName}
                      onChange={(e) => setProdName(e.target.value)}
                      required
                    />
                    <Input
                      label="Slug"
                      value={prodSlug}
                      onChange={(e) => setProdSlug(e.target.value)}
                      required
                    />
                    <Input
                      label="Base price (minor units)"
                      type="number"
                      value={prodPriceMinor}
                      onChange={(e) => setProdPriceMinor(e.target.value)}
                      required
                    />
                    <div>
                      <Button type="submit">Add product</Button>
                    </div>
                  </Stack>
                </form>

                {products.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <strong>{p.name}</strong> ({p.currency_code}{' '}
                      {(p.base_price_minor / 100).toFixed(2)})
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <Badge
                        variant={p.manual_availability === 'AVAILABLE' ? 'success' : 'warning'}
                      >
                        {p.manual_availability}
                      </Badge>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Toggle availability for ${p.name}`}
                        onClick={() => handleToggleAvailability(p)}
                      >
                        Toggle Sold Out
                      </Button>
                    </div>
                  </div>
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Bulk CSV Import</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleImportCsv}>
              <Stack gap="sm">
                <Textarea
                  label="CSV content"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="category_name,product_name,description,price,currency,sku,status"
                />
                <div>
                  <Button type="submit" variant="outline">
                    Validate CSV
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Published Versions ({versions.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="sm">
              {versions.map((v) => (
                <div key={v.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>
                    Version v{v.version_number} ({v.status})
                  </span>
                  <code>{v.content_hash.slice(0, 12)}</code>
                </div>
              ))}
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
