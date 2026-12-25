'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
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
import { LoadingState } from '@/components/common/StateViews';
import { SettingsLayout } from '@/components/layout';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/providers/ToastProvider';
import {
  businessContextService,
  type OrganizationProfileDTO,
} from '@/services/business-context.service';

export default function OrganizationProfilePage(props: {
  params: Promise<{ organizationId: string }>;
}) {
  const params = use(props.params);
  const { status, accessToken } = useAuth();
  const { notify } = useToast();

  const [profile, setProfile] = useState<OrganizationProfileDTO | null>(null);
  const [legalName, setLegalName] = useState('');
  const [businessType, setBusinessType] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [taxIdentifier, setTaxIdentifier] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('IN');
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === 'loading') return;
    if (!accessToken) {
      setLoaded(false);
      setProfile(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoaded(false);
    setError(null);
    setProfile(null);
    setLegalName('');
    setBusinessType('');
    setRegistrationNumber('');
    setTaxIdentifier('');
    setContactEmail('');
    setContactPhone('');
    setCity('');
    setCountryCode('IN');

    businessContextService
      .getOrgProfile(accessToken, params.organizationId)
      .then((res) => {
        if (cancelled) return;
        const p = res.data;
        if (!p) return;
        setProfile(p);
        setLegalName(p.legal_name ?? '');
        setBusinessType(p.business_type ?? '');
        setRegistrationNumber(p.registration_number ?? '');
        setTaxIdentifier(p.tax_identifier ?? '');
        setContactEmail(p.contact_email ?? '');
        setContactPhone(p.contact_phone ?? '');
        setCity(p.city ?? '');
        setCountryCode(p.country_code);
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
  }, [status, accessToken, params.organizationId]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!accessToken || !loaded || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await businessContextService.updateOrgProfile(
        accessToken,
        params.organizationId,
        {
          legal_name: legalName,
          business_type: businessType,
          registration_number: registrationNumber,
          tax_identifier: taxIdentifier,
          contact_email: contactEmail,
          contact_phone: contactPhone,
          city,
          country_code: countryCode,
        },
      );
      setProfile(res.data ?? null);
      notify({ title: 'Organization profile saved', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsLayout
      title="Organization Profile"
      description="Legal identity, registration numbers, tax identifiers, and business contact details."
      breadcrumbs={[
        { label: 'Organizations', href: '/dashboard/organizations' },
        { label: 'Overview', href: `/dashboard/organizations/${params.organizationId}` },
        { label: 'Legal Profile' },
      ]}
      actions={
        profile && (
          <Badge variant={profile.verification_status === 'verified' ? 'success' : 'outline'}>
            {profile.verification_status}
          </Badge>
        )
      }
    >
      {loading && <LoadingState message="Loading organization profile..." />}
      {!loading && !accessToken && (
        <Alert variant="info" title="Sign in required">
          Please{' '}
          <Link
            href={`/login?next=${encodeURIComponent(`/dashboard/organizations/${params.organizationId}/profile`)}`}
          >
            sign in
          </Link>{' '}
          to manage your organization legal profile.
        </Alert>
      )}
      {error && <Alert variant="destructive">{error}</Alert>}
      {!loading && accessToken && loaded && (
        <Card>
          <CardHeader>
            <CardTitle>Legal &amp; Business Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Input
                  label="Legal name"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                />
                <Input
                  label="Business type"
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                />
                <Input
                  label="Registration number"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                />
                <Input
                  label="Tax identifier"
                  value={taxIdentifier}
                  onChange={(e) => setTaxIdentifier(e.target.value)}
                />
                <Input
                  label="Contact email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                />
                <Input
                  label="Contact phone"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
                <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
                <Input
                  label="Country code (ISO-2)"
                  maxLength={2}
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                />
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
