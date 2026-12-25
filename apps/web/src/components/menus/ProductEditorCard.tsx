'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Textarea,
} from '@menu-it/ui';
import { ImageUploader } from '@/components/media/ImageUploader';
import { formatMinorToMajorInput, parseMajorPriceToMinor, slugify } from '@/lib/format';
import { type UploadedFileDTO } from '@/services/files-api';
import { menuApi, type MenuProductDTO, type OptionGroupDTO } from '@/services/menu-api';

const DIETARY_OPTIONS = [
  { code: 'VEGETARIAN', label: 'Vegetarian' },
  { code: 'NON_VEG', label: 'Non-Veg' },
  { code: 'EGG', label: 'Contains Egg' },
  { code: 'VEGAN', label: 'Vegan' },
  { code: 'JAIN', label: 'Jain' },
  { code: 'GLUTEN_FREE', label: 'Gluten-Free' },
] as const;

const ALLERGEN_OPTIONS = [
  'DAIRY',
  'NUTS',
  'PEANUTS',
  'GLUTEN',
  'SOY',
  'EGGS',
  'FISH',
  'SHELLFISH',
  'SESAME',
] as const;

export interface ProductEditorCardProps {
  token: string;
  organizationId: string;
  categoryId: string;
  product: MenuProductDTO | null;
  currencyCode?: string;
  onSaved: (saved: MenuProductDTO) => void;
  onCancel: () => void;
  mediaSlot?: React.ReactNode;
}

export function ProductEditorCard({
  token,
  organizationId,
  categoryId,
  product,
  currencyCode = 'INR',
  onSaved,
  onCancel,
  mediaSlot,
}: ProductEditorCardProps) {
  const isEditing = Boolean(product);
  const [name, setName] = useState(product?.name ?? '');
  const [slug, setSlug] = useState(product?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(Boolean(product));
  const [shortDescription, setShortDescription] = useState(product?.short_description ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [priceMajor, setPriceMajor] = useState(
    product ? formatMinorToMajorInput(product.base_price_minor) : '249.00',
  );
  const [isFeatured, setIsFeatured] = useState(product?.is_featured ?? false);
  const [dietaryAttributes, setDietaryAttributes] = useState<string[]>(
    product?.dietary_attributes ?? [],
  );
  const [allergens, setAllergens] = useState<string[]>(
    (product?.allergens ?? []).map((item) => item.allergen_code.toUpperCase()),
  );
  const [ingredientDescription, setIngredientDescription] = useState(
    product?.ingredient_description ?? '',
  );
  const [imageUrl, setImageUrl] = useState<string | null>(product?.image_url ?? null);
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(
    product?.thumbnail_url ?? product?.image_url ?? null,
  );
  const [mediaRowId, setMediaRowId] = useState<string | null>(product?.media?.[0]?.id ?? null);
  const [pendingAssetId, setPendingAssetId] = useState<string | null>(null);

  const [variantGroups, setVariantGroups] = useState<OptionGroupDTO[]>([]);
  const [addonGroups, setAddonGroups] = useState<OptionGroupDTO[]>([]);
  const [newVariantGroupName, setNewVariantGroupName] = useState('');
  const [newAddonGroupName, setNewAddonGroupName] = useState('');
  const [optionDrafts, setOptionDrafts] = useState<Record<string, { name: string; price: string }>>(
    {},
  );

  const [saving, setSaving] = useState(false);
  const [removingGroupId, setRemovingGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(product?.name ?? '');
    setSlug(product?.slug ?? '');
    setSlugTouched(Boolean(product));
    setShortDescription(product?.short_description ?? '');
    setDescription(product?.description ?? '');
    setPriceMajor(product ? formatMinorToMajorInput(product.base_price_minor) : '249.00');
    setIsFeatured(product?.is_featured ?? false);
    setDietaryAttributes(product?.dietary_attributes ?? []);
    setAllergens((product?.allergens ?? []).map((item) => item.allergen_code.toUpperCase()));
    setIngredientDescription(product?.ingredient_description ?? '');
    setImageUrl(product?.image_url ?? null);
    setThumbnailUrl(product?.thumbnail_url ?? product?.image_url ?? null);
    setMediaRowId(product?.media?.[0]?.id ?? null);
    setPendingAssetId(null);
    setError(null);
  }, [product]);

  useEffect(() => {
    setVariantGroups([]);
    setAddonGroups([]);
    if (!product) {
      return;
    }
    let active = true;
    Promise.all([
      menuApi.listVariantGroups(token, organizationId, product.id),
      menuApi.listAddonGroups(token, organizationId, product.id),
    ])
      .then(([vgRes, agRes]) => {
        if (!active) return;
        setVariantGroups(vgRes.data ?? []);
        setAddonGroups(agRes.data ?? []);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? `Unable to load variant/add-on groups: ${err.message}`
            : 'Unable to load variant/add-on groups.',
        );
      });
    return () => {
      active = false;
    };
  }, [token, organizationId, product]);

  const toggleDietary = (code: string) => {
    setDietaryAttributes((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  };

  const toggleAllergen = (code: string) => {
    setAllergens((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code],
    );
  };

  const reloadOptionGroups = async (productId: string) => {
    const [vgRes, agRes] = await Promise.all([
      menuApi.listVariantGroups(token, organizationId, productId),
      menuApi.listAddonGroups(token, organizationId, productId),
    ]);
    setVariantGroups(vgRes.data ?? []);
    setAddonGroups(agRes.data ?? []);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanName = name.trim();
    const cleanSlug = (slug.trim() || slugify(cleanName)).toLowerCase();
    const priceMinor = parseMajorPriceToMinor(priceMajor);
    if (!cleanName || !cleanSlug) {
      setError('Item name and slug are required.');
      return;
    }
    if (priceMinor < 0) {
      setError('Price must be zero or a positive number.');
      return;
    }

    setSaving(true);
    try {
      const savedRes =
        isEditing && product
          ? await menuApi.updateProduct(token, organizationId, product.id, {
              name: cleanName,
              slug: cleanSlug,
              short_description: shortDescription.trim() || null,
              description: description.trim() || null,
              base_price_minor: priceMinor,
              currency_code: product.currency_code || currencyCode,
              is_featured: isFeatured,
            })
          : await menuApi.createProduct(token, organizationId, categoryId, {
              name: cleanName,
              slug: cleanSlug,
              short_description: shortDescription.trim() || undefined,
              description: description.trim() || undefined,
              base_price_minor: priceMinor,
              currency_code: currencyCode,
              is_featured: isFeatured,
            });

      const created = savedRes.data!;
      const dietaryRes = await menuApi.updateProductDietary(token, organizationId, created.id, {
        dietary_attributes: dietaryAttributes,
        allergens: allergens.map((code) => ({
          allergen_code: code,
          declaration: 'contains',
        })),
        ingredient_description: ingredientDescription.trim() || null,
      });
      let finalProduct = dietaryRes.data ?? created;
      if (isEditing && product) {
        finalProduct = {
          ...finalProduct,
          image_url: imageUrl,
          thumbnail_url: thumbnailUrl,
          alt_text: imageUrl ? cleanName : null,
          media:
            imageUrl && mediaRowId
              ? [
                  {
                    id: mediaRowId,
                    media_asset_id: product.media?.[0]?.media_asset_id ?? pendingAssetId ?? '',
                    media_role: 'primary',
                    display_order: 0,
                    alt_text: cleanName,
                    image_url: imageUrl,
                    thumbnail_url: thumbnailUrl,
                  },
                ]
              : [],
        };
      } else if (!isEditing && pendingAssetId) {
        const mediaRes = await menuApi.attachProductMedia(token, organizationId, created.id, {
          media_asset_id: pendingAssetId,
          media_role: 'primary',
          alt_text: cleanName,
        });
        if (mediaRes.data) {
          finalProduct = {
            ...finalProduct,
            image_url: mediaRes.data.image_url,
            thumbnail_url: mediaRes.data.thumbnail_url,
            alt_text: mediaRes.data.alt_text,
            media: [mediaRes.data],
          };
        }
      }
      onSaved(finalProduct);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save menu item.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddVariantGroup = async () => {
    if (!product || !newVariantGroupName.trim()) return;
    setError(null);
    try {
      await menuApi.createVariantGroup(token, organizationId, product.id, {
        name: newVariantGroupName.trim(),
      });
      setNewVariantGroupName('');
      await reloadOptionGroups(product.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add variant group.');
    }
  };

  const handleAddAddonGroup = async () => {
    if (!product || !newAddonGroupName.trim()) return;
    setError(null);
    try {
      await menuApi.createAddonGroup(token, organizationId, product.id, {
        name: newAddonGroupName.trim(),
      });
      setNewAddonGroupName('');
      await reloadOptionGroups(product.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add add-on group.');
    }
  };

  const handleAddGroupOption = async (kind: 'variant' | 'addon', groupId: string) => {
    if (!product) return;
    const draft = optionDrafts[groupId] ?? { name: '', price: '0' };
    if (!draft.name.trim()) return;
    const priceMinor = parseMajorPriceToMinor(draft.price || '0');
    if (priceMinor < 0) {
      setError('Option price adjustment must be zero or positive.');
      return;
    }
    setError(null);
    try {
      if (kind === 'variant') {
        await menuApi.createVariantOption(token, organizationId, groupId, {
          name: draft.name.trim(),
          price_adjustment_minor: priceMinor,
        });
      } else {
        await menuApi.createAddonOption(token, organizationId, groupId, {
          name: draft.name.trim(),
          price_adjustment_minor: priceMinor,
        });
      }
      setOptionDrafts((prev) => ({ ...prev, [groupId]: { name: '', price: '0' } }));
      await reloadOptionGroups(product.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add option.');
    }
  };

  return (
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
          <CardTitle>{isEditing ? `Edit Item: ${product?.name}` : 'Add Menu Item'}</CardTitle>
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
          {error && <Alert variant="destructive">{error}</Alert>}

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
            }}
          >
            <Input
              label="Item Name"
              value={name}
              onChange={(e) => {
                const next = e.target.value;
                setName(next);
                if (!slugTouched) setSlug(slugify(next));
              }}
              placeholder="Truffle Mushroom Pasta"
              required
            />
            <Input
              label="Item Slug"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(e.target.value);
              }}
              placeholder="truffle-mushroom-pasta"
              required
            />
            <Input
              label={`Base Price (${product?.currency_code ?? currencyCode})`}
              type="number"
              min="0"
              step="0.01"
              value={priceMajor}
              onChange={(e) => setPriceMajor(e.target.value)}
              required
            />
          </div>

          <Input
            label="Short Description"
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="Hand-rolled fettuccine in black truffle cream"
          />

          <Textarea
            label="Full Description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Preparation details, portion size, or pairing notes"
          />

          <Checkbox
            label="Featured signature item"
            checked={isFeatured}
            onChange={(e) => setIsFeatured(e.target.checked)}
          />

          <fieldset
            style={{
              border: '1px solid var(--border-color, #e5e7eb)',
              borderRadius: '8px',
              padding: '12px',
            }}
          >
            <legend style={{ fontWeight: 600, fontSize: '0.875rem', padding: '0 6px' }}>
              Dietary Labels
            </legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
              {DIETARY_OPTIONS.map((opt) => (
                <Checkbox
                  key={opt.code}
                  label={opt.label}
                  checked={dietaryAttributes.includes(opt.code)}
                  onChange={() => toggleDietary(opt.code)}
                />
              ))}
            </div>
          </fieldset>

          <fieldset
            style={{
              border: '1px solid var(--border-color, #e5e7eb)',
              borderRadius: '8px',
              padding: '12px',
            }}
          >
            <legend style={{ fontWeight: 600, fontSize: '0.875rem', padding: '0 6px' }}>
              Allergen Declarations
            </legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
              {ALLERGEN_OPTIONS.map((code) => (
                <Checkbox
                  key={code}
                  label={code}
                  checked={allergens.includes(code)}
                  onChange={() => toggleAllergen(code)}
                />
              ))}
            </div>
            <Input
              label="Ingredient Summary"
              value={ingredientDescription}
              onChange={(e) => setIngredientDescription(e.target.value)}
              placeholder="Wheat pasta, cream, porcini mushrooms, parmesan"
            />
          </fieldset>

          <ImageUploader
            label="Dish Photo"
            token={token}
            organizationId={organizationId}
            currentImageUrl={imageUrl}
            previewAlt={name || 'Dish photo preview'}
            onUploaded={async (uploaded: UploadedFileDTO) => {
              if (product) {
                const res = await menuApi.attachProductMedia(token, organizationId, product.id, {
                  media_asset_id: uploaded.id,
                  media_role: 'primary',
                  alt_text: name.trim() || product.name,
                });
                setImageUrl(res.data?.image_url ?? uploaded.content_url);
                setThumbnailUrl(
                  res.data?.thumbnail_url ?? uploaded.thumbnail_url ?? uploaded.content_url,
                );
                setMediaRowId(res.data?.id ?? null);
                setPendingAssetId(uploaded.id);
              } else {
                setPendingAssetId(uploaded.id);
                setImageUrl(uploaded.content_url);
                setThumbnailUrl(uploaded.thumbnail_url ?? uploaded.content_url);
              }
            }}
            onRemove={async () => {
              if (product && mediaRowId) {
                await menuApi.deleteProductMedia(token, organizationId, product.id, mediaRowId);
              }
              setPendingAssetId(null);
              setMediaRowId(null);
              setImageUrl(null);
              setThumbnailUrl(null);
            }}
          />

          {mediaSlot}

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {isEditing ? 'Save Item Changes' : 'Create Item'}
            </Button>
          </div>
        </form>

        {isEditing && product && (
          <div
            style={{
              marginTop: '20px',
              paddingTop: '16px',
              borderTop: '1px solid var(--border-color, #e5e7eb)',
              display: 'grid',
              gap: '16px',
            }}
          >
            <div>
              <h3 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Variant & Add-On Groups</h3>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                  <Input
                    label="New Variant Group (e.g. Portion Size)"
                    value={newVariantGroupName}
                    onChange={(e) => setNewVariantGroupName(e.target.value)}
                    placeholder="Portion Size"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!newVariantGroupName.trim()}
                    onClick={handleAddVariantGroup}
                  >
                    Add Variant
                  </Button>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                  <Input
                    label="New Add-on Group (e.g. Extra Toppings)"
                    value={newAddonGroupName}
                    onChange={(e) => setNewAddonGroupName(e.target.value)}
                    placeholder="Extra Toppings"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!newAddonGroupName.trim()}
                    onClick={handleAddAddonGroup}
                  >
                    Add Group
                  </Button>
                </div>
              </div>
            </div>

            {[
              ...variantGroups.map((g) => ({ ...g, kind: 'variant' as const })),
              ...addonGroups.map((g) => ({ ...g, kind: 'addon' as const })),
            ].map((grp) => {
              const draft = optionDrafts[grp.id] ?? { name: '', price: '0' };
              return (
                <div
                  key={grp.id}
                  style={{
                    border: '1px solid var(--border-color, #e5e7eb)',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    display: 'grid',
                    gap: '8px',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <strong>{grp.name}</strong>
                      <Badge variant="default">
                        {grp.kind === 'variant' ? 'Variant' : 'Add-on'}
                      </Badge>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={removingGroupId === grp.id}
                      onClick={async () => {
                        setError(null);
                        setRemovingGroupId(grp.id);
                        try {
                          if (grp.kind === 'variant') {
                            await menuApi.deleteVariantGroup(token, organizationId, grp.id);
                          } else {
                            await menuApi.deleteAddonGroup(token, organizationId, grp.id);
                          }
                          await reloadOptionGroups(product.id);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : 'Unable to remove option group.',
                          );
                        } finally {
                          setRemovingGroupId(null);
                        }
                      }}
                    >
                      Remove Group
                    </Button>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {grp.options.length === 0 ? (
                      <span className="page-subtitle">No options added yet.</span>
                    ) : (
                      grp.options.map((opt) => (
                        <Badge key={opt.id} variant="outline">
                          {opt.name} (+{formatMinorToMajorInput(opt.price_adjustment_minor)})
                        </Badge>
                      ))
                    )}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      gap: '8px',
                      alignItems: 'flex-end',
                      flexWrap: 'wrap',
                    }}
                  >
                    <Input
                      label="Option Name"
                      value={draft.name}
                      onChange={(e) =>
                        setOptionDrafts((prev) => ({
                          ...prev,
                          [grp.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      placeholder="Large / Extra Cheese"
                    />
                    <Input
                      label="Extra Price"
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.price}
                      onChange={(e) =>
                        setOptionDrafts((prev) => ({
                          ...prev,
                          [grp.id]: { ...draft, price: e.target.value },
                        }))
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleAddGroupOption(grp.kind, grp.id)}
                    >
                      Add Option
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
