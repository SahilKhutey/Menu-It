'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import type { OrganizationInvitationDTO, OrganizationMemberDTO } from '@menu-it/shared-types';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  Dialog,
  DialogFooter,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';
import {
  createOrgInvitation,
  listOrgInvitations,
  listOrgMembers,
  revokeOrgInvitation,
} from '@/services/org-api';

export default function OrganizationMembersPage() {
  const params = useParams<{ organizationId: string }>();
  const auth = useOptionalAuth();
  const [members, setMembers] = useState<OrganizationMemberDTO[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitationDTO[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('manager');
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<OrganizationInvitationDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!params.organizationId) return;
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) {
      setMembers([]);
      setInvitations([]);
      setLastInviteLink(null);
      setMessage(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const token = auth?.accessToken ?? undefined;
      const [mRes, iRes] = await Promise.all([
        listOrgMembers(params.organizationId, token),
        listOrgInvitations(params.organizationId, token),
      ]);
      setMembers(mRes.data ?? []);
      setInvitations(iRes.data ?? []);
    } finally {
      setLoading(false);
    }
  }, [params.organizationId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setMembers([]);
    setInvitations([]);
    setLastInviteLink(null);
    setMessage(null);
    setError(null);
    setRevokeTarget(null);
    loadData().catch((err) =>
      setError(err instanceof Error ? err.message : 'Unable to load organization members.'),
    );
  }, [loadData]);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setMessage(null);
    setError(null);
    setLastInviteLink(null);
    setSubmitting(true);
    try {
      const res = await createOrgInvitation(
        params.organizationId,
        { email: inviteEmail.trim(), role: inviteRole },
        auth?.accessToken ?? undefined,
      );
      const token = (res.data as { invitation_token?: string } | undefined)?.invitation_token;
      if (token && typeof window !== 'undefined') {
        setLastInviteLink(
          `${window.location.origin}/accept-invitation?token=${encodeURIComponent(token)}`,
        );
      }
      setInviteEmail('');
      setMessage('Invitation sent.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite member.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Container size="lg" style={{ padding: '40px 24px', display: 'grid', gap: '24px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'grid', gap: 6 }}>
          <Link href={`/dashboard/organizations/${params.organizationId}`}>
            ← Back to Organization
          </Link>
          <h1 style={{ margin: 0 }}>Team &amp; Invitations</h1>
        </div>
        <Button
          variant="outline"
          loading={loading}
          onClick={() =>
            loadData().catch((err) =>
              setError(err instanceof Error ? err.message : 'Unable to load organization members.'),
            )
          }
        >
          Refresh
        </Button>
      </div>
      {auth && auth.status === 'unauthenticated' && (
        <Alert variant="info" title="Sign in required">
          Please{' '}
          <Link
            href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}/members`)}`}
          >
            sign in
          </Link>{' '}
          to manage organization members and invitations.
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}
      {lastInviteLink && (
        <Alert variant="info">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span>
              Share this invitation link directly:{' '}
              <code style={{ wordBreak: 'break-all' }}>{lastInviteLink}</code>
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(lastInviteLink);
                  setMessage('Invitation link copied.');
                } catch {
                  setError('Unable to copy invitation link.');
                }
              }}
            >
              Copy Link
            </Button>
          </div>
        </Alert>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Invite Team Member</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleInvite}
            style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}
          >
            <Input
              label="Member email address"
              type="email"
              placeholder="teammate@restaurant.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
            <Select
              label="Member role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
              options={[
                { value: 'admin', label: 'Admin' },
                { value: 'manager', label: 'Manager' },
                { value: 'staff', label: 'Staff' },
                { value: 'viewer', label: 'Viewer' },
              ]}
            />
            <Button
              type="submit"
              loading={submitting}
              disabled={Boolean(auth && !auth.accessToken)}
            >
              Send Invitation
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active Members ({members.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 14 }}>
              No active members found.
            </p>
          ) : (
            <Stack gap="sm">
              {members.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '8px 0',
                    borderBottom: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {m.user_display_name || m.user_email || `User: ${m.user_id}`}
                    </div>
                    {m.user_display_name && m.user_email && (
                      <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                        {m.user_email}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <Badge variant="primary">{m.role}</Badge>
                    <Badge variant="default">{m.status}</Badge>
                  </div>
                </div>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invitations ({invitations.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 14 }}>
              No pending invitations.
            </p>
          ) : (
            <Stack gap="sm">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    padding: '8px 0',
                    borderBottom: '1px solid var(--border)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong>{inv.email}</strong> ({inv.role})
                    <div style={{ fontSize: 12, color: 'var(--muted-foreground)' }}>
                      Expires {new Date(inv.expires_at).toLocaleDateString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Badge variant={inv.status === 'pending' ? 'warning' : 'default'}>
                      {inv.status}
                    </Badge>
                    {inv.status === 'pending' && (
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Revoke invitation for ${inv.email}`}
                        onClick={() => setRevokeTarget(inv)}
                      >
                        Revoke
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </Stack>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => {
          if (!revoking) setRevokeTarget(null);
        }}
        title="Revoke pending invitation?"
        description={
          revokeTarget
            ? `Revoke the invitation sent to ${revokeTarget.email}? The invite link will stop working immediately.`
            : undefined
        }
      >
        <DialogFooter>
          <Button variant="outline" disabled={revoking} onClick={() => setRevokeTarget(null)}>
            Keep Invitation
          </Button>
          <Button
            variant="destructive"
            loading={revoking}
            onClick={async () => {
              if (!revokeTarget || revoking) return;
              const target = revokeTarget;
              setRevoking(true);
              setError(null);
              try {
                await revokeOrgInvitation(
                  params.organizationId,
                  target.id,
                  auth?.accessToken ?? undefined,
                );
                setRevokeTarget(null);
                setMessage(`Revoked invitation for ${target.email}.`);
                await loadData();
              } catch (err) {
                setRevokeTarget(null);
                setError(err instanceof Error ? err.message : 'Unable to revoke invitation.');
              } finally {
                setRevoking(false);
              }
            }}
          >
            Revoke Invitation
          </Button>
        </DialogFooter>
      </Dialog>
    </Container>
  );
}
