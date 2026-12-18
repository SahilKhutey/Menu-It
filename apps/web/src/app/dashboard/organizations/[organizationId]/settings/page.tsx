'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Container,
  Input,
} from '@menu-it/ui';
import { useOptionalAuth } from '@/hooks/useAuth';
import { getOrganization, updateOrganization } from '@/services/org-api';

export default function OrganizationSettingsPage() {
  const params = useParams<{ organizationId: string }>();
  const auth = useOptionalAuth();
  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!params.organizationId) return;
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) return;

    setError(null);
    getOrganization(params.organizationId, auth?.accessToken ?? undefined)
      .then((res) => {
        if (res.data) {
          setName(res.data.name);
          setLegalName(res.data.legal_name ?? '');
          setEmail(res.data.email ?? '');
          setPhone(res.data.phone ?? '');
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Unable to load organization settings.'),
      );
  }, [params.organizationId, auth?.status, auth?.accessToken]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setStatusMsg(null);
    setError(null);
    setSaving(true);
    try {
      await updateOrganization(
        params.organizationId,
        {
          name: name.trim(),
          legal_name: legalName.trim() || null,
          email: email.trim() || null,
          phone: phone.trim() || null,
        },
        auth?.accessToken ?? undefined,
      );
      setStatusMsg('Organization profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Container size="sm" style={{ padding: '40px 24px' }}>
      <Link href={`/dashboard/organizations/${params.organizationId}`}>← Back to Organization</Link>
      <Card style={{ marginTop: '16px' }}>
        <CardHeader>
          <CardTitle>Organization Profile &amp; Settings</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} style={{ display: 'grid', gap: '16px' }}>
            {auth && auth.status === 'unauthenticated' && (
              <Alert variant="info">
                Please <Link href="/login">sign in</Link> to update organization settings.
              </Alert>
            )}
            {error && <Alert variant="destructive">{error}</Alert>}
            {statusMsg && <Alert variant="success">{statusMsg}</Alert>}
            <Input
              label="Display Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Input
              label="Legal Name"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
            />
            <Input
              label="Business Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
            />
            <Input
              label="Phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Button type="submit" loading={saving}>
              Save Settings
            </Button>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}
