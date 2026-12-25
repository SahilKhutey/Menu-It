'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
  Dialog,
  DialogFooter,
  EmptyState,
  Grid,
  Input,
  Select,
  Spinner,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  createOrgInvitation,
  listOrgInvitations,
  listOrgMembers,
  revokeOrgInvitation,
} from '@/services/org-api';

export default function StaffManagementPage() {
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();

  const authStatus = auth?.status;
  const accessToken = auth?.accessToken ?? '';
  const hasAuthProvider = Boolean(auth);
  const organizations = orgCtx?.organizations ?? [];
  const organizationId = orgCtx?.activeOrganization?.id ?? '';

  const [members, setMembers] = useState<OrganizationMemberDTO[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitationDTO[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('manager');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [lastInviteLink, setLastInviteLink] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<OrganizationInvitationDTO | null>(null);

  const loadStaff = useCallback(async () => {
    if (!organizationId) return;
    if (hasAuthProvider && (authStatus === 'loading' || !accessToken)) return;

    setLoading(true);
    setError(null);
    try {
      const token = accessToken || undefined;
      const [mRes, iRes] = await Promise.all([
        listOrgMembers(organizationId, token),
        listOrgInvitations(organizationId, token),
      ]);
      setMembers(mRes.data ?? []);
      setInvitations(iRes.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organization team.');
    } finally {
      setLoading(false);
    }
  }, [organizationId, accessToken, authStatus, hasAuthProvider]);

  useEffect(() => {
    setMembers([]);
    setInvitations([]);
    setLastInviteLink(null);
    setMessage(null);
    void loadStaff();
  }, [loadStaff]);

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!organizationId || !inviteEmail.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    setMessage(null);
    setLastInviteLink(null);
    try {
      const res = await createOrgInvitation(
        organizationId,
        { email: inviteEmail.trim(), role: inviteRole },
        accessToken || undefined,
      );
      const token = (res.data as { invitation_token?: string } | undefined)?.invitation_token;
      if (token && typeof window !== 'undefined') {
        setLastInviteLink(
          `${window.location.origin}/accept-invitation?token=${encodeURIComponent(token)}`,
        );
      }
      setInviteEmail('');
      setMessage('Team invitation created.');
      notify({ title: 'Invitation created', variant: 'success' });
      await loadStaff();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const isUnauthenticated = hasAuthProvider && authStatus === 'unauthenticated' && !accessToken;

  return (
    <PageContainer
      title="Staff & Invitations"
      description="Invite team members, review active organization memberships, and configure role permissions."
      actions={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="outline" loading={loading} onClick={() => void loadStaff()}>
            Refresh
          </Button>
          <Link href="/settings/roles">
            <Button variant="outline">Configure Roles</Button>
          </Link>
          <Link
            href={
              organizationId
                ? `/dashboard/organizations/${organizationId}/members`
                : '/dashboard/organizations'
            }
          >
            <Button>Organization Members</Button>
          </Link>
        </div>
      }
    >
      <Stack gap="lg">
        {error && <Alert variant="destructive">{error}</Alert>}
        {message && <Alert variant="success">{message}</Alert>}
        {lastInviteLink && (
          <Alert variant="info">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>
                Share this invitation link directly if email delivery is disabled:{' '}
                <code style={{ wordBreak: 'break-all' }}>{lastInviteLink}</code>
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(lastInviteLink);
                    notify({ title: 'Invitation link copied', variant: 'success' });
                  } catch {
                    notify({ title: 'Copy failed', variant: 'error' });
                  }
                }}
              >
                Copy Link
              </Button>
            </div>
          </Alert>
        )}

        {isUnauthenticated ? (
          <EmptyState
            title="Sign in to manage team members"
            description="Sign in with an organization owner or admin account to invite staff and assign roles."
            action={
              <Link href="/login">
                <Button>Sign In</Button>
              </Link>
            }
          />
        ) : !organizationId && !loading ? (
          <EmptyState
            title="Select an organization"
            description="Create or select an organization to invite team members and manage access."
            action={
              <Link href="/dashboard/organizations">
                <Button>Open Organizations</Button>
              </Link>
            }
          />
        ) : (
          <>
            {organizations.length > 1 && orgCtx && (
              <Card>
                <CardContent style={{ padding: 16 }}>
                  <Select
                    label="Active organization"
                    value={organizationId}
                    onChange={(e) => void orgCtx.switchOrganization(e.target.value)}
                    options={organizations.map((org) => ({
                      value: org.id,
                      label: `${org.name} (${org.role})`,
                    }))}
                  />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Invite Team Member</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleInvite}>
                  <Grid minColumnWidth="220px" gap="md">
                    <Input
                      label="Team member email"
                      type="email"
                      required
                      placeholder="chef@restaurant.com"
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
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
                    <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                      <Button type="submit" loading={submitting}>
                        Send Invitation
                      </Button>
                    </div>
                  </Grid>
                </form>
              </CardContent>
            </Card>

            {loading ? (
              <Card>
                <CardContent
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 24 }}
                >
                  <Spinner />
                  <span>Loading team directory...</span>
                </CardContent>
              </Card>
            ) : (
              <Grid minColumnWidth="300px" gap="md">
                <Card>
                  <CardHeader>
                    <CardTitle>Active Team Members ({members.length})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {members.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                        No members found in this organization.
                      </p>
                    ) : (
                      <Stack gap="sm">
                        {members.map((member) => (
                          <div
                            key={member.id}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 12,
                              paddingBottom: 8,
                              borderBottom: '1px solid var(--border)',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 600 }}>
                                {member.user_display_name ||
                                  member.user_email ||
                                  `User ${member.user_id}`}
                              </div>
                              <div
                                style={{
                                  fontSize: 'var(--text-sm)',
                                  color: 'var(--muted-foreground)',
                                }}
                              >
                                {member.user_email && member.user_display_name
                                  ? `${member.user_email} · `
                                  : ''}
                                {member.joined_at
                                  ? `Joined ${new Date(member.joined_at).toLocaleDateString()}`
                                  : 'Organization member'}
                              </div>
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <Badge variant="primary">{member.role}</Badge>
                              <Badge variant="outline">{member.status}</Badge>
                            </div>
                          </div>
                        ))}
                      </Stack>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Pending Invitations ({invitations.length})</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {invitations.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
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
                              paddingBottom: 8,
                              borderBottom: '1px solid var(--border)',
                            }}
                          >
                            <div>
                              <div style={{ fontWeight: 600 }}>{inv.email}</div>
                              <div
                                style={{
                                  fontSize: 'var(--text-sm)',
                                  color: 'var(--muted-foreground)',
                                }}
                              >
                                Expires {new Date(inv.expires_at).toLocaleDateString()}
                              </div>
                            </div>
                            <div
                              style={{
                                display: 'flex',
                                gap: 6,
                                alignItems: 'center',
                                flexWrap: 'wrap',
                              }}
                            >
                              <Badge variant="outline">{inv.role}</Badge>
                              <Badge variant={inv.status === 'pending' ? 'warning' : 'success'}>
                                {inv.status}
                              </Badge>
                              {inv.status === 'pending' && (
                                <Button
                                  variant="outline"
                                  size="sm"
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
              </Grid>
            )}
          </>
        )}
      </Stack>
      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke pending invitation?"
        description={
          revokeTarget
            ? `Revoke the invitation sent to ${revokeTarget.email}? The existing invite link will immediately stop working.`
            : undefined
        }
      >
        <DialogFooter>
          <Button variant="outline" onClick={() => setRevokeTarget(null)}>
            Keep Invitation
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = revokeTarget;
              setRevokeTarget(null);
              if (!target || !organizationId) return;
              setError(null);
              try {
                await revokeOrgInvitation(organizationId, target.id, accessToken || undefined);
                notify({ title: 'Invitation revoked', variant: 'info' });
                await loadStaff();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Unable to revoke invitation.');
              }
            }}
          >
            Revoke Invitation
          </Button>
        </DialogFooter>
      </Dialog>
    </PageContainer>
  );
}
