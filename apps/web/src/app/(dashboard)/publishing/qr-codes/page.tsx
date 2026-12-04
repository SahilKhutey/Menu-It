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
import { publishingApi, type QRCodeDTO } from '@/services/publishing-api';

export default function QRCodesStudioPage() {
  const { accessToken } = useAuth();
  const { activeOrganization, availableRestaurants } = useActiveOrganization();
  const { notify } = useToast();

  const [restaurantId, setRestaurantId] = useState('');
  const [qrCodes, setQrCodes] = useState<QRCodeDTO[]>([]);
  const [label, setLabel] = useState('');
  const [targetType, setTargetType] = useState('restaurant');
  const [tableNumber, setTableNumber] = useState('');
  const [previewSvg, setPreviewSvg] = useState<string | null>(null);
  const [previewLabel, setPreviewLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!restaurantId && availableRestaurants.length > 0) {
      setRestaurantId(availableRestaurants[0].id);
    }
  }, [availableRestaurants, restaurantId]);

  const loadQrCodes = useCallback(async () => {
    if (!accessToken || !activeOrganization || !restaurantId) return;
    setError(null);
    try {
      const res = await publishingApi.listQrCodes(accessToken, activeOrganization.id, restaurantId);
      setQrCodes(res.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load QR codes.');
    }
  }, [accessToken, activeOrganization, restaurantId]);

  useEffect(() => {
    void loadQrCodes();
  }, [loadQrCodes]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!accessToken || !activeOrganization || !restaurantId || !label.trim()) return;
    try {
      await publishingApi.createQrCode(accessToken, activeOrganization.id, restaurantId, {
        label: label.trim(),
        target_type: targetType,
        table_number: targetType === 'table' ? tableNumber.trim() : null,
      });
      setLabel('');
      setTableNumber('');
      notify({ title: 'QR code created', variant: 'success' });
      await loadQrCodes();
    } catch (err) {
      notify({
        title: 'Create QR failed',
        description: err instanceof Error ? err.message : 'Unable to create QR code.',
        variant: 'error',
      });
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
      setPreviewLabel(qr.label);
    } catch (err) {
      notify({
        title: 'SVG preview failed',
        description: err instanceof Error ? err.message : 'Unable to render QR SVG.',
        variant: 'error',
      });
    }
  }

  function handleDownloadSvg() {
    if (!previewSvg) return;
    const blob = new Blob([previewSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(previewLabel || 'menu-qr').toLowerCase().replace(/\s+/g, '-')}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <PageContainer
      title="QR Code Studio"
      description="Generate, preview, and download scannable SVG QR codes for restaurants and tables."
    >
      <Stack gap="lg">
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
                    { value: 'table', label: 'Table' },
                  ]}
                />
              </div>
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
                <Button type="submit">Generate QR</Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {previewSvg && (
          <Card>
            <CardHeader>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <CardTitle>QR Preview — {previewLabel}</CardTitle>
                <Button onClick={handleDownloadSvg}>Download SVG</Button>
              </div>
            </CardHeader>
            <CardContent>
              <div
                style={{ maxWidth: 240, background: '#fff', padding: 12, borderRadius: 12 }}
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
            </CardContent>
          </Card>
        )}

        {qrCodes.length === 0 ? (
          <EmptyState
            title="No QR codes generated"
            description="Create a restaurant or table QR code above to start distributing your digital menu."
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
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
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button
                        variant="outline"
                        aria-label={`Preview SVG for QR code ${qr.label}`}
                        onClick={() => handlePreview(qr)}
                      >
                        Preview SVG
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
                        onClick={async () => {
                          if (!accessToken || !activeOrganization) return;
                          setError(null);
                          try {
                            await publishingApi.deleteQrCode(
                              accessToken,
                              activeOrganization.id,
                              restaurantId,
                              qr.id,
                            );
                            await loadQrCodes();
                          } catch (err) {
                            setError(
                              err instanceof Error ? err.message : 'Unable to delete QR code.',
                            );
                          }
                        }}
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
    </PageContainer>
  );
}
