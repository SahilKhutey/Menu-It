import { describe, expect, it, vi } from 'vitest';
import { restaurantConfigApi } from '../../src/services/restaurant-config-api';

describe('restaurantConfigApi', () => {
  it('calls restaurant profile endpoint without duplicate /api/v1 prefix and forwards auth/org headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({
        success: true,
        data: { id: '1', display_name: 'Spice House', version: 2 },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await restaurantConfigApi.updateProfile(
      'rest-1',
      { display_name: 'Spice House' },
      { token: 'jwt-token', organizationId: 'org-1' },
    );
    expect(res.data?.display_name).toBe('Spice House');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/restaurants\/rest-1\/profile$/);
    expect(url).not.toContain('/api/v1/api/v1');
    expect(init.method).toBe('PATCH');
    expect(init.headers).toMatchObject({
      Authorization: 'Bearer jwt-token',
      'X-Organization-ID': 'org-1',
    });
  });

  it('calls publish endpoint without duplicate /api/v1 prefix', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({
        success: true,
        data: { id: 'p1', status: 'published', published_revision: 1 },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await restaurantConfigApi.publishProfile(
      'rest-1',
      { public_slug: 'spice-house' },
      { token: 'jwt-token', organizationId: 'org-1' },
    );
    expect(res.data?.status).toBe('published');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/restaurants\/rest-1\/publish$/);
    expect(url).not.toContain('/api/v1/api/v1');
    expect(init.method).toBe('POST');
  });
});
