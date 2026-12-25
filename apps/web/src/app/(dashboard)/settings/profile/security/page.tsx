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
  Input,
  Stack,
} from '@menu-it/ui';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { LoadingState } from '@/components/common/StateViews';
import { SettingsLayout } from '@/components/layout';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { authService } from '@/services/auth.service';
import { securityService, type SecurityEventDTO } from '@/services/security.service';
import { sessionService, type UserSessionDTO } from '@/services/session.service';

export default function AccountSecurityPage() {
  const { status, accessToken, logout } = useAuth();
  const { notify } = useToast();

  const [sessions, setSessions] = useState<UserSessionDTO[]>([]);
  const [events, setEvents] = useState<SecurityEventDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  const [revokeSessionTarget, setRevokeSessionTarget] = useState<UserSessionDTO | null>(null);
  const [revokeOthersOpen, setRevokeOthersOpen] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  const loadSecurityData = useCallback(async (token: string) => {
    setLoading(true);
    setError(null);
    try {
      const [sessRes, evRes] = await Promise.all([
        sessionService.listSessions(token),
        securityService.listEvents(token, 20),
      ]);
      setSessions(sessRes.data ?? []);
      setEvents(evRes.data ?? []);
      setLoaded(true);
    } catch (err) {
      setLoaded(false);
      setSessions([]);
      setEvents([]);
      setError(err instanceof Error ? err.message : 'Failed to load security data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === 'loading') return;
    if (!accessToken) {
      setLoaded(false);
      setSessions([]);
      setEvents([]);
      setLoading(false);
      return;
    }
    void loadSecurityData(accessToken);
  }, [status, accessToken, loadSecurityData]);

  const handleRevokeSession = async (sessionId: string) => {
    if (!accessToken || revoking) return;
    setError(null);
    setRevoking(true);
    try {
      await sessionService.revokeSession(accessToken, sessionId);
      setRevokeSessionTarget(null);
      notify({ title: 'Session revoked', variant: 'success' });
      await loadSecurityData(accessToken);
    } catch (err) {
      setRevokeSessionTarget(null);
      setError(err instanceof Error ? err.message : 'Failed to revoke session.');
    } finally {
      setRevoking(false);
    }
  };

  const handleRevokeOthers = async () => {
    if (!accessToken || revoking) return;
    setError(null);
    setRevoking(true);
    try {
      const res = await sessionService.revokeOtherSessions(accessToken);
      setRevokeOthersOpen(false);
      notify({
        title: `Revoked ${res.data?.revoked_sessions ?? 0} other sessions`,
        variant: 'success',
      });
      await loadSecurityData(accessToken);
    } catch (err) {
      setRevokeOthersOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to revoke other sessions.');
    } finally {
      setRevoking(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || changingPassword) return;
    if (newPassword.length < 12) {
      notify({ title: 'New password must be at least 12 characters.', variant: 'error' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      notify({ title: 'New passwords do not match.', variant: 'error' });
      return;
    }
    setChangingPassword(true);
    try {
      await authService.changePassword(accessToken, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      notify({ title: 'Password updated', variant: 'success' });
    } catch (err) {
      notify({
        title: 'Password change failed',
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleDeactivate = async () => {
    if (!accessToken || deactivating) return;
    setError(null);
    setDeactivating(true);
    try {
      await securityService.deactivateAccount(accessToken);
      setDeactivateOpen(false);
      await logout();
      notify({ title: 'Account deactivated', variant: 'info' });
    } catch (err) {
      setDeactivateOpen(false);
      setError(err instanceof Error ? err.message : 'Failed to deactivate account.');
    } finally {
      setDeactivating(false);
    }
  };

  return (
    <SettingsLayout
      title="Account Security"
      description="Manage active sessions, password credentials, and security activity."
      breadcrumbs={[
        { label: 'Settings', href: '/settings' },
        { label: 'Profile', href: '/settings/profile' },
        { label: 'Security' },
      ]}
    >
      {loading && <LoadingState message="Loading security overview..." />}
      {!loading && !accessToken && (
        <Alert variant="info" title="Sign in required">
          Please <Link href="/login?next=/settings/profile/security">sign in</Link> to manage your
          security settings.
        </Alert>
      )}
      {!loading && error && <Alert variant="destructive">{error}</Alert>}

      {!loading && accessToken && loaded && (
        <Stack gap="lg">
          <Card>
            <CardHeader>
              <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
              >
                <CardTitle>Active Sessions ({sessions.length})</CardTitle>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={sessions.length <= 1 || revoking}
                  onClick={() => setRevokeOthersOpen(true)}
                >
                  Revoke other sessions
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {sessions.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                  No active sessions found.
                </p>
              ) : (
                <Stack gap="sm">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 0',
                        borderBottom: '1px solid var(--border)',
                      }}
                    >
                      <div>
                        <strong>{s.user_agent || 'Unknown device'}</strong>
                        <p
                          style={{
                            margin: 0,
                            fontSize: 'var(--text-xs)',
                            color: 'var(--muted-foreground)',
                          }}
                        >
                          IP: {s.ip_address || 'Unknown'} · Last active:{' '}
                          {new Date(s.last_activity_at).toLocaleString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={revoking}
                        aria-label={`Revoke session ${s.user_agent || 'Unknown device'}`}
                        onClick={() => setRevokeSessionTarget(s)}
                      >
                        Revoke
                      </Button>
                    </div>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleChangePassword}>
                <Stack gap="md">
                  <Input
                    label="Current password"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="New password"
                    type="password"
                    hint="Minimum 12 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="Confirm new password"
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    required
                  />
                  <div>
                    <Button type="submit" loading={changingPassword}>
                      Update password
                    </Button>
                  </div>
                </Stack>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recent Security Events</CardTitle>
            </CardHeader>
            <CardContent>
              {events.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--muted-foreground)' }}>
                  No recent events recorded.
                </p>
              ) : (
                <Stack gap="sm">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>
                        {ev.event_type} ({ev.action})
                      </span>
                      <Badge variant={ev.outcome === 'success' ? 'success' : 'warning'}>
                        {ev.outcome}
                      </Badge>
                    </div>
                  ))}
                </Stack>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Deactivate Account</CardTitle>
            </CardHeader>
            <CardContent>
              <Button variant="destructive" onClick={() => setDeactivateOpen(true)}>
                Deactivate account
              </Button>
            </CardContent>
          </Card>
        </Stack>
      )}

      <ConfirmDialog
        open={revokeSessionTarget !== null}
        destructive
        loading={revoking}
        title="Revoke this session?"
        description="That device will be signed out immediately. If this is your current device, you will need to sign in again."
        confirmLabel="Revoke session"
        onConfirm={() => {
          if (revokeSessionTarget) void handleRevokeSession(revokeSessionTarget.id);
        }}
        onCancel={() => setRevokeSessionTarget(null)}
      />

      <ConfirmDialog
        open={revokeOthersOpen}
        destructive
        loading={revoking}
        title="Revoke all other sessions?"
        description="Every other signed-in device will be logged out immediately."
        confirmLabel="Revoke others"
        onConfirm={() => void handleRevokeOthers()}
        onCancel={() => setRevokeOthersOpen(false)}
      />

      <ConfirmDialog
        open={deactivateOpen}
        destructive
        loading={deactivating}
        title="Deactivate your account?"
        description="Your active sessions will be revoked immediately and you will be signed out."
        confirmLabel="Deactivate"
        onConfirm={handleDeactivate}
        onCancel={() => setDeactivateOpen(false)}
      />
    </SettingsLayout>
  );
}
