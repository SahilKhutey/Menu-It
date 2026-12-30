'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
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
import { PublicLayout } from '@/components/layout';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { APIClientError } from '@/services/api-client';
import { createOrganization } from '@/services/org-api';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function OrganizationOnboardingPage() {
  const router = useRouter();
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [currencyCode, setCurrencyCode] = useState('INR');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [countryCode, setCountryCode] = useState('IN');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !slug.trim()) {
      setError('Organization name and URL slug are required.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createOrganization(
        {
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
          currency_code: currencyCode.trim().toUpperCase(),
          timezone: timezone.trim(),
          country_code: countryCode.trim().toUpperCase(),
        },
        auth?.accessToken ?? undefined,
      );
      if (res.data) {
        await orgCtx?.refreshContext(res.data.id);
        router.push(`/dashboard/organizations/${res.data.id}/restaurants/new?onboarding=1`);
      }
    } catch (err) {
      if (err instanceof APIClientError) {
        setError(`${err.message} (Request ID: ${err.requestId ?? 'n/a'})`);
      } else {
        setError('Unable to create organization. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicLayout>
      <Container size="sm" style={{ padding: '48px 24px' }}>
        <h1 style={{ margin: '0 0 16px' }}>Create Your Organization</h1>
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info" title="Sign in required" style={{ marginBottom: '16px' }}>
            Please <Link href="/login?next=/onboarding/organization">sign in</Link> before creating
            an organization.
          </Alert>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Organization Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
              {error && <Alert variant="destructive">{error}</Alert>}
              <label style={{ display: 'grid', gap: '6px' }}>
                <span>Organization Name</span>
                <Input
                  value={name}
                  onChange={(e) => {
                    const nextName = e.target.value;
                    setName(nextName);
                    if (!slugTouched) {
                      setSlug(toSlug(nextName));
                    }
                  }}
                  placeholder="ABC Hospitality Pvt. Ltd."
                  required
                />
              </label>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span>URL Slug</span>
                <Input
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(e.target.value);
                  }}
                  placeholder="abc-hospitality"
                  required
                />
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <label style={{ display: 'grid', gap: '6px' }}>
                  <span>Country (ISO-2)</span>
                  <Input
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    maxLength={2}
                    required
                  />
                </label>
                <label style={{ display: 'grid', gap: '6px' }}>
                  <span>Currency (ISO-3)</span>
                  <Input
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value)}
                    maxLength={3}
                    required
                  />
                </label>
              </div>
              <label style={{ display: 'grid', gap: '6px' }}>
                <span>IANA Time Zone</span>
                <Input
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Asia/Kolkata"
                  required
                />
              </label>
              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  justifyContent: 'flex-end',
                  alignItems: 'center',
                }}
              >
                <Link href="/dashboard/organizations" className="secondary-button">
                  Cancel
                </Link>
                <Button type="submit" disabled={submitting || auth?.status === 'unauthenticated'}>
                  {submitting ? 'Creating...' : 'Create Organization'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </Container>
    </PublicLayout>
  );
}
