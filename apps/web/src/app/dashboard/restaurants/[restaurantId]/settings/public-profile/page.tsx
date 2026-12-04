'use client';

import { useState, use } from 'react';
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
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { restaurantConfigApi } from '@/services/restaurant-config-api';

export default function RestaurantPublicProfilePage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const [publicSlug, setPublicSlug] = useState('');
  const [pubStatus, setPubStatus] = useState<string>('draft');
  const [revision, setRevision] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const handlePublish = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await restaurantConfigApi.publishProfile(params.restaurantId, {
        public_slug: publicSlug.trim() || undefined,
      });
      if (res.data) {
        setPubStatus(res.data.status);
        setRevision(res.data.published_revision ?? null);
        setMessage(`Published revision ${res.data.published_revision}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish restaurant profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnpublish = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await restaurantConfigApi.unpublishProfile(params.restaurantId);
      if (res.data) setPubStatus(res.data.status);
      setMessage('Public profile unpublished.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unpublish restaurant profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PageContainer
      title="Public Profile & Publishing"
      description="Control public storefront visibility, slug overrides, and published profile revisions."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Public Profile' },
      ]}
      actions={
        <Badge variant={pubStatus === 'published' ? 'success' : 'outline'}>{pubStatus}</Badge>
      }
    >
      <Stack gap="md">
        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Storefront Publication</CardTitle>
          </CardHeader>
          <CardContent>
            <Stack gap="md">
              <Input
                label="Public Slug (optional override)"
                value={publicSlug}
                onChange={(e) => setPublicSlug(e.target.value)}
              />
              {revision !== null && (
                <p
                  style={{
                    margin: 0,
                    fontSize: 'var(--text-sm)',
                    color: 'var(--muted-foreground)',
                  }}
                >
                  Published Revision: v{revision}
                </p>
              )}
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <Button onClick={handlePublish} loading={saving}>
                  Publish Profile
                </Button>
                <Button variant="secondary" onClick={handleUnpublish} disabled={saving}>
                  Unpublish
                </Button>
              </div>
            </Stack>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
