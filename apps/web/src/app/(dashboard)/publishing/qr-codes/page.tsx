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
import { downloadBlobFile, downloadTextFile, slugify } from '@/lib/format';
import { useToast } from '@/providers/ToastProvider';
import { publishingApi, type QRCodeDTO } from '@/services/publishing-api';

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
  const [label, setLabel] = useState('');
  const [targetType, setTargetType] = useState('restaurant');
  const [branchId, setBranchId] = useState('');
  const [tableNumber, setTableNumber] = useState('');
  const [previewSvg, setPreviewSvg] = useState<string | null>(null);
  const [previewQr, setPreviewQr] = useState<QRCodeDTO | null>(null);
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
      const res = await publishingApi.listQrCodes(accessToken, activeOrganization.id, restaurantId);
      setQrCodes(res.data ?? []);
    } catch (err) {
      setQrCodes([]);
      setError(err instanceof Error ? err.message : 'Unable to load QR codes.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, activeOrganization, restaurantId]);

  useEffect(() => {
    setQrCodes([]);
    setPreviewQr(null);
    setPreviewSvg(null);
    void loadQrCodes();
  }, [loadQrCodes]);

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
        <Button
          variant="outline"
          loading={loading}
          disabled={!accessToken || !restaurantId}
          onClick={() => void loadQrCodes()}
        >
          Refresh
        </Button>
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
