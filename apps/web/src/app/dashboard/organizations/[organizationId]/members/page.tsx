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
  Input,
} from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';
import { createOrgInvitation, listOrgInvitations, listOrgMembers } from '@/services/org-api';

export default function OrganizationMembersPage() {
  const params = useParams<{ organizationId: string }>();
  const auth = useOptionalAuth();
  const [members, setMembers] = useState<OrganizationMemberDTO[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitationDTO[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('manager');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    if (!params.organizationId) return;
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) return;

    setError(null);
    const token = auth?.accessToken ?? undefined;
    const [mRes, iRes] = await Promise.all([
      listOrgMembers(params.organizationId, token),
      listOrgInvitations(params.organizationId, token),
    ]);
    setMembers(mRes.data ?? []);
    setInvitations(iRes.data ?? []);
  }, [params.organizationId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadData().catch((err) =>
      setError(err instanceof Error ? err.message : 'Unable to load organization members.'),
    );
  }, [loadData]);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setMessage(null);
    setError(null);
    setSubmitting(true);
    try {
      await createOrgInvitation(
        params.organizationId,
        { email: inviteEmail, role: inviteRole },
        auth?.accessToken ?? undefined,
      );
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
      <Link href={`/dashboard/organizations/${params.organizationId}`}>← Back to Organization</Link>
      <h1 style={{ margin: 0 }}>Team &amp; Invitations</h1>
      {error && <Alert variant="destructive">{error}</Alert>}
      {message && <Alert variant="success">{message}</Alert>}
      <Card>
        <CardHeader>
          <CardTitle>Invite Team Member</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInvite} style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <Input
              aria-label="Member email address"
              type="email"
              placeholder="teammate@restaurant.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
            <select
              aria-label="Member role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value)}
            >
              <option value="admin">Admin</option>
              <option value="manager">Manager</option>
              <option value="staff">Staff</option>
              <option value="viewer">Viewer</option>
            </select>
            <Button type="submit" loading={submitting}>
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
          <ul style={{ display: 'grid', gap: '8px', listStyle: 'none', padding: 0 }}>
            {members.map((m) => (
              <li key={m.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>User: {m.user_id}</span>
                <span>
                  <Badge variant="primary">{m.role}</Badge>{' '}
                  <Badge variant="default">{m.status}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Invitations ({invitations.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <ul style={{ display: 'grid', gap: '8px', listStyle: 'none', padding: 0 }}>
            {invitations.map((inv) => (
              <li key={inv.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  {inv.email} ({inv.role})
                </span>
                <Badge variant="default">{inv.status}</Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Container>
  );
}
