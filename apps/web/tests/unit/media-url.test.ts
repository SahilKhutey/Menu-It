import { afterEach, describe, expect, it } from 'vitest';
import { resolveMediaUrl } from '@/lib/format';

describe('resolveMediaUrl SSR public origin safety', () => {
  const origApiBase = process.env.API_BASE_URL;
  const origPublicApiBase = process.env.NEXT_PUBLIC_API_BASE_URL;

  afterEach(() => {
    if (origApiBase === undefined) delete process.env.API_BASE_URL;
    else process.env.API_BASE_URL = origApiBase;
    if (origPublicApiBase === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = origPublicApiBase;
  });

  it('prefers NEXT_PUBLIC_API_BASE_URL over internal Docker API_BASE_URL', () => {
    process.env.API_BASE_URL = 'http://api:8000/api/v1';
    process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.menuit.example/api/v1';
    expect(resolveMediaUrl('/api/v1/files/hero.webp')).toBe(
      'https://api.menuit.example/api/v1/files/hero.webp',
    );
  });

  it('preserves absolute HTTPS URLs untouched', () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.menuit.example/api/v1';
    expect(resolveMediaUrl('https://cdn.menuit.example/hero.webp')).toBe(
      'https://cdn.menuit.example/hero.webp',
    );
  });
});
