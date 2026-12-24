'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Input, Stack } from '@menu-it/ui';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import { SettingsLayout } from '@/components/layout';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import { userService } from '@/services/user.service';

export default function UserProfileSettingsPage() {
  const { status, accessToken, setUser } = useAuth();
  const { notify } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [locale, setLocale] = useState('en-US');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'loading') return;
    if (!accessToken) {
      setLoaded(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoaded(false);
    setError(null);
    userService
      .getProfile(accessToken)
      .then((res) => {
        if (cancelled) return;
        const p = res.data;
        if (!p) return;
        setDisplayName(p.display_name);
        setFirstName(p.first_name ?? '');
        setLastName(p.last_name ?? '');
        setPhoneNumber(p.phone_number ?? '');
        setTimezone(p.timezone);
        setLocale(p.locale);
        setLoaded(true);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load profile.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, accessToken]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !loaded || saving) return;
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setError(null);
    setSaving(true);

    try {
      const res = await userService.updateProfile(accessToken, {
        display_name: displayName.trim(),
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone_number: phoneNumber.trim(),
        timezone: timezone.trim(),
        locale: locale.trim(),
      });
      if (res.data) {
        setUser({
          id: res.data.user_id,
          email: res.data.email,
          display_name: res.data.display_name,
          email_verified: res.data.email_verified,
          status: res.data.status,
          created_at: res.data.created_at,
          updated_at: res.data.updated_at,
        });
      }
      notify({ title: 'Profile updated', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsLayout
      title="User Profile"
      description="Manage your personal information and account preferences."
      breadcrumbs={[{ label: 'Settings', href: '/settings' }, { label: 'Profile' }]}
      actions={
        <Link href="/settings/profile/security" className="secondary-button">
          Security &amp; Sessions
        </Link>
      }
    >
      {loading && <LoadingState message="Loading your profile..." />}
      {!loading && !accessToken && (
        <Alert variant="info" title="Sign in required">
          Please <Link href="/login?next=/settings/profile">sign in</Link> to view and manage your
          profile.
        </Alert>
      )}
      {!loading && error && <ErrorState message={error} />}
      {!loading && accessToken && loaded && (
        <Card>
          <CardHeader>
            <CardTitle>Personal Information</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit}>
              <Stack gap="md">
                <Input
                  label="Display name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
                <Input
                  label="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <Input
                  label="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
                <Input
                  label="Phone number"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                />
                <Input
                  label="Timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                />
                <Input label="Locale" value={locale} onChange={(e) => setLocale(e.target.value)} />
                <div>
                  <Button type="submit" loading={saving}>
                    Save profile
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>
      )}
    </SettingsLayout>
  );
}
