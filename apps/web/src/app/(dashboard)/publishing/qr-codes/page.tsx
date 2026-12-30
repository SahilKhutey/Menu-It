'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageContainer } from '@/components/shell';
import { useRestaurantScope } from '@/hooks/useRestaurantScope';
import { downloadBlobFile, downloadTextFile, resolveMediaUrl, slugify } from '@/lib/format';
import { useToast } from '@/providers/ToastProvider';
import { publishingApi, type QRCodeDTO } from '@/services/publishing-api';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function QRCodesStudioPage() {
  const {
    accessToken,
    activeOrganization,
    availableRestaurants,
    availableBranches,
    activeRestaurant,
    restaurantId,
    setRestaurantId,
  } = useRestaurantScope();
  const { notify } = useToast();

  const [qrCodes, setQrCodes] = useState<QRCodeDTO[]>([]);
  const [restaurantLogoUrl, setRestaurantLogoUrl] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [targetType, setTargetType] = useState('restaurant');
  const [branchId, setBranchId] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [previewSvg, setPreviewSvg] = useState<string | null>(null);
  const [previewQr, setPreviewQr] = useState<QRCodeDTO | null>(null);
  const [printSheetItems, setPrintSheetItems] = useState<Array<{ qr: QRCodeDTO; svg: string }>>([]);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [bulkMode, setBulkMode] = useState<'range' | 'floor_tables'>('range');
  const [bulkPrefix, setBulkPrefix] = useState('T-');
  const [bulkStart, setBulkStart] = useState('1');
  const [bulkEnd, setBulkEnd] = useState('10');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<QRCodeDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const restaurantBranches = useMemo(
    () => availableBranches.filter((b) => b.restaurant_id === restaurantId),
    [availableBranches, restaurantId],
  );

  useEffect(() => {
    setBranchId((current) => {
      if (current && restaurantBranches.some((b) => b.id === current)) return current;
      return restaurantBranches[0]?.id ?? '';
    });
  }, [restaurantBranches]);

  const loadQrCodes = useCallback(async () => {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setLoading(true);
    setError(null);
    try {
      const [res, brandingRes] = await Promise.all([
        publishingApi.listQrCodes(accessToken, activeOrganization.id, restaurantId),
        restaurantConfigApi
          .getBranding(restaurantId, {
            token: accessToken,
            organizationId: activeOrganization.id,
          })
          .catch(() => null),
      ]);
      setQrCodes(res.data ?? []);
      setRestaurantLogoUrl(resolveMediaUrl(brandingRes?.data?.logo_url ?? null) ?? null);
    } catch (err) {
      setQrCodes([]);
      setError(err instanceof Error ? err.message : 'Unable to load QR codes.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, restaurantId]);

  useEffect(() => {
    setQrCodes([]);
    setRestaurantLogoUrl(null);
    setPreviewQr(null);
    setPreviewSvg(null);
    setPrintSheetItems([]);
    void loadQrCodes();
  }, [loadQrCodes]);

  async function handleBulkCreate(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setBulkBusy(true);
    setError(null);
    try {
      const startNum = Number(bulkStart) || 1;
      const endNum = Number(bulkEnd) || startNum;
      const res = await publishingApi.bulkCreateQrCodes(
        accessToken,
        activeOrganization.id,
        restaurantId,
        {
          mode: bulkMode,
          branch_id: branchId || null,
          ...(bulkMode === 'range'
            ? {
                prefix: bulkPrefix.trim() || 'T-',
                start_number: startNum,
                end_number: endNum,
                pad_width: 2,
              }
            : {}),
        },
      );
      const createdCount = res.data?.created?.length ?? 0;
      const skippedCount = res.data?.skipped?.length ?? 0;
      notify({
        title: `Created ${createdCount} table QR code${createdCount === 1 ? '' : 's'}`,
        description:
          skippedCount > 0 ? `Skipped ${skippedCount} already active table(s).` : undefined,
        variant: createdCount > 0 ? 'success' : 'info',
      });
      await loadQrCodes();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to bulk-generate QR codes.';
      setError(message);
      notify({ title: 'Bulk QR generation failed', description: message, variant: 'error' });
    } finally {
      setBulkBusy(false);
    }
  }

  async function handlePreparePrintSheet() {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    const activeCodes = qrCodes.filter((qr) => qr.is_active);
    if (activeCodes.length === 0) return;
    setLoadingSheet(true);
    setPreviewQr(null);
    setPreviewSvg(null);
    setError(null);
    try {
      const collected: Array<{ qr: QRCodeDTO; svg: string }> = [];
      for (let i = 0; i < activeCodes.length; i += 4) {
        const batch = activeCodes.slice(i, i + 4);
        const batchSvgs = await Promise.all(
          batch.map(async (qr) => ({
            qr,
            svg: await publishingApi.fetchQrSvg(
              accessToken,
              activeOrganization.id,
              restaurantId,
              qr.id,
            ),
          })),
        );
        collected.push(...batchSvgs);
      }
      setPrintSheetItems(collected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to prepare printable QR sheet.');
    } finally {
      setLoadingSheet(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !restaurantId || !label.trim()) return;
    if (targetType === 'branch' && restaurantBranches.length > 0 && !branchId) {
      setError('Select a branch for this branch-targeted QR code.');
      return;
    }
    setError(null);
    try {
      await publishingApi.createQrCode(accessToken, activeOrganization.id, restaurantId, {
        label: label.trim(),
        target_type: targetType,
        branch_id: targetType === 'branch' || branchId ? branchId || null : null,
        table_number: targetType === 'table' ? tableNumber.trim() : null,
      });
      setLabel('');
      setTableNumber('');
      notify({ title: 'QR code created', variant: 'success' });
      await loadQrCodes();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create QR code.';
      setError(message);
      notify({ title: 'Create QR failed', description: message, variant: 'error' });
    }
  }

  async function handlePreview(qr: QRCodeDTO) {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    try {
      const svg = await publishingApi.fetchQrSvg(
        accessToken,
        activeOrganization.id,
        restaurantId,
        qr.id,
      );
      setPrintSheetItems([]);
      setPreviewSvg(svg);
      setPreviewQr(qr);
    } catch (err) {
      notify({
        title: 'SVG preview failed',
        description: err instanceof Error ? err.message : 'Unable to render QR SVG.',
        variant: 'error',
      });
    }
  }

  function handleDownloadSvg() {
    if (!previewSvg || !previewQr) return;
    const filename = `${slugify(previewQr.label || 'menu-qr') || 'menu-qr'}.svg`;
    downloadTextFile(filename, previewSvg, 'image/svg+xml;charset=utf-8');
  }

  async function handleDownloadSvgById(qrId: string, qrLabel: string) {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    try {
      const svg = await publishingApi.fetchQrSvg(
        accessToken,
        activeOrganization.id,
        restaurantId,
        qrId,
      );
      const filename = `${slugify(qrLabel || 'menu-qr') || 'menu-qr'}.svg`;
      downloadTextFile(filename, svg, 'image/svg+xml;charset=utf-8');
    } catch (err) {
      notify({
        title: 'SVG download failed',
        description: err instanceof Error ? err.message : 'Unable to download QR SVG.',
        variant: 'error',
      });
    }
  }

  async function handleDownloadPng(qrId: string, qrLabel: string) {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    try {
      const blob = await publishingApi.fetchQrPng(
        accessToken,
        activeOrganization.id,
        restaurantId,
        qrId,
      );
      const filename = `${slugify(qrLabel || 'menu-qr') || 'menu-qr'}.png`;
      downloadBlobFile(filename, blob);
    } catch (err) {
      notify({
        title: 'PNG download failed',
        description: err instanceof Error ? err.message : 'Unable to download QR PNG.',
        variant: 'error',
      });
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || !accessToken || !activeOrganization || !restaurantId) return;
    setError(null);
    try {
      await publishingApi.deleteQrCode(
        accessToken,
        activeOrganization.id,
        restaurantId,
        deleteTarget.id,
      );
      if (previewQr?.id === deleteTarget.id) {
        setPreviewQr(null);
        setPreviewSvg(null);
      }
      setDeleteTarget(null);
      notify({ title: 'QR code deleted', variant: 'info' });
      await loadQrCodes();
    } catch (err) {
      setDeleteTarget(null);
      setError(err instanceof Error ? err.message : 'Unable to delete QR code.');
    }
  }

  return (
    <PageContainer
      title="QR Code Studio"
      description="Generate, preview, print, and download scannable SVG and PNG QR codes for restaurants, branches, and tables."
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            variant="outline"
            loading={loadingSheet}
            disabled={
              !accessToken || !restaurantId || qrCodes.filter((q) => q.is_active).length === 0
            }
            onClick={() => void handlePreparePrintSheet()}
          >
            Print All Active Cards
          </Button>
          <Button
            variant="outline"
            loading={loading}
            disabled={!accessToken || !restaurantId}
            onClick={() => void loadQrCodes()}
          >
            Refresh
          </Button>
        </div>
      }
    >
      <Stack gap="lg">
        {!accessToken && (
          <Alert variant="info">
            Please <Link href="/login?next=/publishing/qr-codes">sign in</Link> to manage QR codes.
          </Alert>
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          {availableRestaurants.length > 0 && (
            <div style={{ minWidth: 260 }}>
              <Select
                label="Restaurant"
                value={restaurantId}
                onChange={(e) => setRestaurantId(e.target.value)}
                options={availableRestaurants.map((r) => ({ value: r.id, label: r.name }))}
              />
            </div>
          )}
          <Link href="/publishing">
            <Button variant="outline">Back to Publishing Center</Button>
          </Link>
        </div>

        {error && <Alert variant="destructive">{error}</Alert>}

        <Card>
          <CardHeader>
            <CardTitle>Create New QR Code</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 220px' }}>
                <Input
                  label="Label"
                  placeholder="Main Entrance Poster"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  required
                />
              </div>
              <div style={{ minWidth: 160 }}>
                <Select
                  label="Target Type"
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value)}
                  options={[
                    { value: 'restaurant', label: 'Restaurant' },
                    { value: 'branch', label: 'Branch' },
                    { value: 'table', label: 'Table' },
                  ]}
                />
              </div>
              {(targetType === 'branch' || restaurantBranches.length > 0) && (
                <div style={{ minWidth: 180 }}>
                  <Select
                    label="Branch (optional)"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    options={[
                      { value: '', label: 'Main Storefront' },
                      ...restaurantBranches.map((b) => ({ value: b.id, label: b.name })),
                    ]}
                  />
                </div>
              )}
              {targetType === 'table' && (
                <div style={{ minWidth: 140 }}>
                  <Input
                    label="Table Number"
                    placeholder="T-12"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    required
                  />
                </div>
              )}
              <div style={{ alignSelf: 'flex-end' }}>
                <Button
                  type="submit"
                  disabled={!accessToken || !activeOrganization || !restaurantId}
                >
                  Generate QR
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Bulk Generate Table QR Codes</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleBulkCreate}
              style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}
            >
              <div style={{ minWidth: 190 }}>
                <Select
                  label="Source"
                  value={bulkMode}
                  onChange={(e) => setBulkMode(e.target.value as 'range' | 'floor_tables')}
                  options={[
                    { value: 'range', label: 'Number Range (e.g. T-01..T-10)' },
                    { value: 'floor_tables', label: 'Import from Floor Tables' },
                  ]}
                />
              </div>
              {restaurantBranches.length > 0 && (
                <div style={{ minWidth: 180 }}>
                  <Select
                    label="Branch"
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    options={[
                      { value: '', label: 'Main Storefront' },
                      ...restaurantBranches.map((b) => ({ value: b.id, label: b.name })),
                    ]}
                  />
                </div>
              )}
              {bulkMode === 'range' && (
                <>
                  <div style={{ width: 100 }}>
                    <Input
                      label="Prefix"
                      value={bulkPrefix}
                      maxLength={12}
                      onChange={(e) => setBulkPrefix(e.target.value)}
                    />
                  </div>
                  <div style={{ width: 100 }}>
                    <Input
                      label="Start #"
                      type="number"
                      min={1}
                      max={999}
                      value={bulkStart}
                      onChange={(e) => setBulkStart(e.target.value)}
                      required
                    />
                  </div>
                  <div style={{ width: 100 }}>
                    <Input
                      label="End #"
                      type="number"
                      min={1}
                      max={999}
                      value={bulkEnd}
                      onChange={(e) => setBulkEnd(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}
              <div style={{ alignSelf: 'flex-end' }}>
                <Button
                  type="submit"
                  loading={bulkBusy}
                  disabled={!accessToken || !activeOrganization || !restaurantId}
                >
                  {bulkMode === 'floor_tables' ? 'Generate for Floor Tables' : 'Generate Range'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {printSheetItems.length > 0 && (
          <Card>
            <CardHeader>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <CardTitle>Printable Table-Tent Sheet ({printSheetItems.length} cards)</CardTitle>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button onClick={() => window.print()}>Print All Cards</Button>
                  <Button variant="outline" onClick={() => setPrintSheetItems([])}>
                    Close Sheet
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div
                data-testid="printable-qr-sheet"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                  gap: 16,
                }}
              >
                {printSheetItems.map(({ qr, svg }) => (
                  <div
                    key={qr.id}
                    className="printable-qr-sheet-card"
                    style={{
                      background: '#fff',
                      color: '#111827',
                      padding: 16,
                      borderRadius: 12,
                      border: '1px solid #d1d5db',
                      textAlign: 'center',
                      display: 'grid',
                      gap: 8,
                      justifyItems: 'center',
                      breakInside: 'avoid',
                    }}
                  >
                    {restaurantLogoUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={restaurantLogoUrl}
                        alt={`${activeRestaurant?.name ?? 'Restaurant'} logo`}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        style={{
                          width: 44,
                          height: 44,
                          objectFit: 'cover',
                          borderRadius: 10,
                          border: '1px solid #e5e7eb',
                        }}
                      />
                    )}
                    <strong style={{ fontSize: '0.95rem' }}>
                      {activeRestaurant?.name ?? 'Digital Menu'}
                    </strong>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{qr.label}</span>
                    {qr.table_number && <Badge variant="outline">Table {qr.table_number}</Badge>}
                    <div
                      style={{ width: 180, background: '#fff', padding: 4 }}
                      dangerouslySetInnerHTML={{ __html: svg }}
                    />
                    <span style={{ fontSize: '0.7rem', color: '#4b5563', wordBreak: 'break-all' }}>
                      Scan to view menu
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {previewSvg && previewQr && (
          <Card>
            <CardHeader>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <CardTitle>Printable QR Card — {previewQr.label}</CardTitle>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <Button onClick={handleDownloadSvg}>Download SVG</Button>
                  <Button
                    variant="outline"
                    onClick={() => void handleDownloadPng(previewQr.id, previewQr.label)}
                  >
                    Download PNG
                  </Button>
                  <Button variant="outline" onClick={() => window.print()}>
                    Print Sheet
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div
                data-testid="printable-qr-card"
                style={{
                  maxWidth: 320,
                  background: '#fff',
                  color: '#111827',
                  padding: 20,
                  borderRadius: 12,
                  border: '1px solid #d1d5db',
                  textAlign: 'center',
                  display: 'grid',
                  gap: 10,
                  justifyItems: 'center',
                }}
              >
                {restaurantLogoUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={restaurantLogoUrl}
                    alt={`${activeRestaurant?.name ?? 'Restaurant'} logo`}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    style={{
                      width: 52,
                      height: 52,
                      objectFit: 'cover',
                      borderRadius: 12,
                      border: '1px solid #e5e7eb',
                    }}
                  />
                )}
                <strong style={{ fontSize: '1rem' }}>
                  {activeRestaurant?.name ?? 'Digital Menu'}
                </strong>
                <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{previewQr.label}</span>
                {previewQr.table_number && (
                  <Badge variant="outline">Table {previewQr.table_number}</Badge>
                )}
                <div
                  style={{ width: 220, background: '#fff', padding: 8 }}
                  dangerouslySetInnerHTML={{ __html: previewSvg }}
                />
                <span style={{ fontSize: '0.75rem', wordBreak: 'break-all', color: '#4b5563' }}>
                  Scan to view menu · {previewQr.target_url}
                </span>
              </div>
            </CardContent>
          </Card>
        )}

        {qrCodes.length === 0 ? (
          <EmptyState
            title="No QR codes generated"
            description="Create a restaurant, branch, or table QR code above to start distributing your digital menu."
          />
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {qrCodes.map((qr) => (
              <Card key={qr.id}>
                <CardContent style={{ padding: 16 }}>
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
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
                      >
                        <strong>{qr.label}</strong>
                        <Badge variant={qr.is_active ? 'success' : 'outline'}>
                          {qr.is_active ? 'Active' : 'Paused'}
                        </Badge>
                        {qr.table_number && (
                          <Badge variant="outline">Table {qr.table_number}</Badge>
                        )}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted-foreground)', marginTop: 4 }}>
                        <code>{qr.target_url}</code> · {qr.scan_count} scans
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <Button
                        variant="outline"
                        aria-label={`Copy link for QR code ${qr.label}`}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(qr.target_url);
                            notify({ title: 'QR link copied', variant: 'success' });
                          } catch {
                            notify({ title: 'Unable to copy link', variant: 'error' });
                          }
                        }}
                      >
                        Copy Link
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={`Preview SVG for QR code ${qr.label}`}
                        onClick={() => handlePreview(qr)}
                      >
                        Preview SVG
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={`Download SVG for QR code ${qr.label}`}
                        onClick={() => void handleDownloadSvgById(qr.id, qr.label)}
                      >
                        Download SVG
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={`Download PNG for QR code ${qr.label}`}
                        onClick={() => void handleDownloadPng(qr.id, qr.label)}
                      >
                        Download PNG
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={`${qr.is_active ? 'Pause' : 'Activate'} QR code ${qr.label}`}
                        onClick={async () => {
                          if (!accessToken || !activeOrganization) return;
                          setError(null);
                          try {
                            await publishingApi.toggleQrCode(
                              accessToken,
                              activeOrganization.id,
                              restaurantId,
                              qr.id,
                              !qr.is_active,
                            );
                            await loadQrCodes();
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to update QR code.',
                            );
                          }
                        }}
                      >
                        {qr.is_active ? 'Pause' : 'Activate'}
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={`Delete QR code ${qr.label}`}
                        onClick={() => setDeleteTarget(qr)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Stack>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete QR Code"
        description={`Permanently delete QR code "${deleteTarget?.label ?? ''}"? Existing printed scans pointing to it will stop resolving.`}
        confirmLabel="Delete QR code"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PageContainer>
  );
}
