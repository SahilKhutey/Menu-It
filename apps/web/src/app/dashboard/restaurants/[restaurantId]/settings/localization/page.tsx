'use client';

import { useEffect, useState, type FormEvent, use } from 'react';
import Link from 'next/link';
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Select,
  Stack,
} from '@menu-it/ui';
import { PageContainer } from '@/components/shell';
import { useOptionalActiveOrganization } from '@/hooks/useActiveOrganization';
import { useOptionalAuth } from '@/hooks/useAuth';
import { resolveOptionalWorkspaceContext } from '@/hooks/useRestaurantScope';
import { useToast } from '@/providers/ToastProvider';
import { restaurantConfigApi, type LocalizationDTO } from '@/services/restaurant-config-api';

const DEFAULT_LOCALIZATION: LocalizationDTO = {
  default_language: 'en',
  supported_languages: ['en'],
  locale: 'en-IN',
  currency: 'INR',
  timezone: 'Asia/Kolkata',
  direction: 'ltr',
};

export default function LocalizationSettingsPage(props: {
  params: Promise<{ restaurantId: string }>;
}) {
  const params = use(props.params);
  const auth = useOptionalAuth();
  const orgCtx = useOptionalActiveOrganization();
  const { notify } = useToast();
  const [config, setConfig] = useState<LocalizationDTO>(DEFAULT_LOCALIZATION);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { reqCtx, isPending } = resolveOptionalWorkspaceContext(auth, orgCtx);

  useEffect(() => {
    if (auth && auth.status === 'loading') return;
    if (auth && !auth.accessToken) return;
    if (orgCtx && !orgCtx.activeOrganization) return;

    let cancelled = false;
    setError(null);
    setConfig(DEFAULT_LOCALIZATION);
    restaurantConfigApi
      .getLocalization(params.restaurantId, reqCtx)
      .then((res) => {
        if (!cancelled && res.data) setConfig(res.data);
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Unable to load localization settings.');
      });
    return () => {
      cancelled = true;
    };
  }, [params.restaurantId, auth?.status, auth?.accessToken, orgCtx?.activeOrganization?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || isPending) return;
    setSaving(true);
    setError(null);
    try {
      await restaurantConfigApi.updateLocalization(params.restaurantId, config, reqCtx);
      notify({ title: 'Localization settings saved', variant: 'success' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save localization settings.');
    } finally {
      setSaving(false);
    }
  };

  const baseLocaleOptions = [
    { value: 'en-IN', label: 'English (India)' },
    { value: 'hi-IN', label: 'Hindi (India)' },
    { value: 'en-US', label: 'English (US)' },
    { value: 'en-GB', label: 'English (UK)' },
    { value: 'ar-AE', label: 'Arabic (UAE)' },
  ];
  const localeOptions = baseLocaleOptions.some((o) => o.value === config.locale)
    ? baseLocaleOptions
    : [...baseLocaleOptions, { value: config.locale, label: config.locale }];

  const baseCurrencyOptions = [
    { value: 'INR', label: 'INR (₹)' },
    { value: 'USD', label: 'USD ($)' },
    { value: 'EUR', label: 'EUR (€)' },
    { value: 'GBP', label: 'GBP (£)' },
    { value: 'AED', label: 'AED (د.إ)' },
  ];
  const currencyOptions = baseCurrencyOptions.some((o) => o.value === config.currency)
    ? baseCurrencyOptions
    : [...baseCurrencyOptions, { value: config.currency, label: config.currency }];

  return (
    <PageContainer
      title="Localization & Regional Settings"
      description="Configure display language, locale, currency, and operating timezone."
      breadcrumbs={[
        { label: 'Settings', href: `/dashboard/restaurants/${params.restaurantId}/settings` },
        { label: 'Localization' },
      ]}
    >
      <Stack gap="md">
        {auth && auth.status === 'unauthenticated' && (
          <Alert variant="info">
            Please <Link href="/login">sign in</Link> to configure localization settings.
          </Alert>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}
        <Card>
          <CardHeader>
            <CardTitle>Regional Preferences</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave}>
              <Stack gap="md">
                <Input
                  label="Default language"
                  hint="ISO language code (e.g., en, hi, ar)"
                  value={config.default_language}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, default_language: e.target.value }))
                  }
                />
                <Select
                  label="Locale"
                  value={config.locale}
                  onChange={(e) => setConfig((prev) => ({ ...prev, locale: e.target.value }))}
                  options={localeOptions}
                />
                <Select
                  label="Currency"
                  value={config.currency}
                  onChange={(e) => setConfig((prev) => ({ ...prev, currency: e.target.value }))}
                  options={currencyOptions}
                />
                <Input
                  label="IANA Timezone"
                  hint="Used for open/closed badges and operating hours (e.g., Asia/Kolkata, UTC, America/New_York)"
                  value={config.timezone}
                  onChange={(e) => setConfig((prev) => ({ ...prev, timezone: e.target.value }))}
                />
                <Select
                  label="Text direction"
                  value={config.direction}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      direction: e.target.value as LocalizationDTO['direction'],
                    }))
                  }
                  options={[
                    { value: 'ltr', label: 'Left-to-Right (LTR)' },
                    { value: 'rtl', label: 'Right-to-Left (RTL)' },
                  ]}
                />
                <div>
                  <Button type="submit" loading={saving} disabled={isPending}>
                    Save localization
                  </Button>
                </div>
              </Stack>
            </form>
          </CardContent>
        </Card>
      </Stack>
    </PageContainer>
  );
}
