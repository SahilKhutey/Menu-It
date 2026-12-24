'use client';

import { useCallback, useEffect, useState, use } from 'react';
import Link from 'next/link';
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
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { publishingApi } from '@/services/publishing-api';
import {
  restaurantConfigApi,
  type ConfigurationRevisionDTO,
} from '@/services/restaurant-config-api';

export default function RestaurantPublicProfilePage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const [publicSlug, setPublicSlug] = useState('');
  const [pubStatus, setPubStatus] = useState<string>('draft');
  const [revision, setRevision] = useState<number | null>(null);
  const [revisions, setRevisions] = useState<ConfigurationRevisionDTO[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);
  const [restoreTargetRev, setRestoreTargetRev] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  const loadPublicationState = useCallback(async () => {
    if (!auth?.accessToken || !orgCtx?.activeOrganization?.id) {
      setPublicSlug('');
      setPubStatus('draft');
      setRevision(null);
      setRevisions([]);
      return;
    }
    setError(null);
    try {
      const [ovRes, revRes] = await Promise.all([
        publishingApi.getOverview(
          auth.accessToken,
          orgCtx.activeOrganization.id,
          params.restaurantId,
        ),
        restaurantConfigApi.listPublications(params.restaurantId, {
          token: auth.accessToken,
          organizationId: orgCtx.activeOrganization.id,
        }),
      ]);
      if (ovRes.data) {
        setPublicSlug(ovRes.data.public_slug);
        setPubStatus(ovRes.data.publication_status);
        setRevision(ovRes.data.published_revision);
      }
      setRevisions(revRes.data ?? []);
    } catch (err) {
      setPublicSlug('');
      setPubStatus('draft');
      setRevision(null);
      setRevisions([]);
      setError(err instanceof Error ? err.message : 'Unable to load storefront publication state.');
    }
  }, [auth?.accessToken, orgCtx?.activeOrganization?.id, params.restaurantId]);

  useEffect(() => {
    void loadPublicationState();
  }, [loadPublicationState]);

  const handlePublish = async () => {
    if (saving || isPending) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await restaurantConfigApi.publishProfile(
        params.restaurantId,
        { public_slug: publicSlug.trim() || undefined },
        reqCtx,
      );
      if (res.data) {
        setPubStatus(res.data.status);
        setRevision(res.data.published_revision ?? null);
        setPublicSlug(res.data.public_slug);
        setMessage(`Published revision v${res.data.published_revision}.`);
        notify({ title: 'Public storefront published', variant: 'success' });
      }
      await loadPublicationState();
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
      const res = await restaurantConfigApi.unpublishProfile(params.restaurantId, reqCtx);
      if (res.data) setPubStatus(res.data.status);
      setMessage('Public profile unpublished.');
      notify({ title: 'Storefront unpublished', variant: 'info' });
      await loadPublicationState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unpublish restaurant profile.');
    } finally {
      setConfirmUnpublishOpen(false);
      setSaving(false);
    }
  };

  const handleRestore = async (revNumber: number) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await restaurantConfigApi.restorePublication(
        params.restaurantId,
        revNumber,
        reqCtx,
      );
      if (res.data) {
        setPubStatus(res.data.status);
        setRevision(res.data.published_revision ?? null);
        setMessage(`Restored revision v${revNumber}.`);
        notify({ title: `Restored revision v${revNumber}`, variant: 'success' });
      }
      await loadPublicationState();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore revision.');
    } finally {
      setRestoreTargetRev(null);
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
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please{' '}
            <Link
              href={`/login?next=${encodeURIComponent(`/dashboard/restaurants/${params.restaurantId}/settings/public-profile`)}`}
            >
              sign in
            </Link>{' '}
            to manage storefront publication.
          </Alert>
        )}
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
                <Button onClick={handlePublish} loading={saving} disabled={isPending}>
                  Publish Profile
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => setConfirmUnpublishOpen(true)}
                  disabled={saving || pubStatus !== 'published'}
                >
                  Unpublish
                </Button>
                {publicSlug && pubStatus === 'published' && (
                  <>
                    <Link
                      href={`/r/${encodeURIComponent(publicSlug)}`}
                      target="_blank"
                      className="secondary-button"
                    >
                      Open Public Storefront
                    </Link>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        try {
                          const url = `${window.location.origin}/r/${encodeURIComponent(publicSlug)}`;
                          await navigator.clipboard.writeText(url);
                          notify({ title: 'Storefront URL copied', variant: 'success' });
                        } catch {
                          notify({ title: 'Unable to copy link', variant: 'error' });
                        }
                      }}
                    >
                      Copy Public Link
                    </Button>
                  </>
                )}
              </div>
            </Stack>
          </CardContent>
        </Card>

        {revisions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Publication History ({revisions.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <Stack gap="sm">
                {revisions.map((rev) => (
                  <div
                    key={rev.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '8px 0',
                      borderBottom: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <strong>Revision v{rev.revision_number}</strong>
                      {rev.change_summary && (
                        <p
                          style={{
                            margin: 0,
                            fontSize: 'var(--text-xs)',
                            color: 'var(--muted-foreground)',
                          }}
                        >
                          {rev.change_summary}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={saving || rev.revision_number === revision}
                      onClick={() => setRestoreTargetRev(rev.revision_number)}
                    >
                      {rev.revision_number === revision ? 'Active' : 'Restore'}
                    </Button>
                  </div>
                ))}
              </Stack>
            </CardContent>
          </Card>
        )}
      </Stack>

      <ConfirmDialog
        open={restoreTargetRev !== null}
        loading={saving}
        title={
          restoreTargetRev !== null ? `Restore revision v${restoreTargetRev}?` : 'Restore revision?'
        }
        description="Your live public storefront profile will immediately revert to the selected revision."
        confirmLabel="Restore revision"
        onConfirm={() => {
          if (restoreTargetRev !== null) void handleRestore(restoreTargetRev);
        }}
        onCancel={() => setRestoreTargetRev(null)}
      />

      <ConfirmDialog
        open={confirmUnpublishOpen}
        destructive
        loading={saving}
        title="Unpublish public storefront?"
        description="Customers scanning your QR code will temporarily see an unpublished message until you publish again."
        confirmLabel="Unpublish"
        onConfirm={() => void handleUnpublish()}
        onCancel={() => setConfirmUnpublishOpen(false)}
      />
    </PageContainer>
  );
}
