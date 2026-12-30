import { afterEach, describe, expect, it, vi } from 'vitest';
import { APIClientError, apiRequest } from '../../src/services/api-client';

describe('Admin API Client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('constructs APIClientError for administrative actions', () => {
    const error = new APIClientError('Permission denied', 403, 'FORBIDDEN', 'req-admin-999');

    expect(error.status).toBe(403);
    expect(error.code).toBe('FORBIDDEN');
    expect(error.requestId).toBe('req-admin-999');
  });

  it('attaches X-Request-ID on requests and wraps network failures as APIClientError', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: { ok: true },
          error: null,
          meta: { request_id: 'req-1', timestamp: '2026-01-01T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await apiRequest<{ ok: boolean }>('/health/platform');
    expect(res.data?.ok).toBe(true);
    const headers = fetchSpy.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['X-Request-ID']).toBeTruthy();

    fetchSpy.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(apiRequest('/health/platform')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });
});
