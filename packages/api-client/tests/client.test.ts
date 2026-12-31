import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  APIClientError,
  buildJsonHeaders,
  createRequestId,
  executeFetchWithTimeout,
  parseSuccessEnvelope,
  resolveApiBaseUrl,
} from '../src/index';

describe('@menu-it/api-client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates request IDs with optional prefixes and builds JSON headers', () => {
    const id = createRequestId('pkg');
    expect(id.startsWith('pkg-')).toBe(true);

    const headers = buildJsonHeaders(
      {
        idempotencyKey: 'idem-1',
        token: 'jwt-1',
        body: JSON.stringify({ hello: 'world' }),
      },
      'web',
    );
    expect(headers['X-Request-ID'].startsWith('web-')).toBe(true);
    expect(headers['Idempotency-Key']).toBe('idem-1');
    expect(headers['Authorization']).toBe('Bearer jwt-1');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('parses valid envelopes, 204 responses, and throws APIClientError on failures', async () => {
    const okRes = new Response(
      JSON.stringify({
        success: true,
        data: { count: 2 },
        error: null,
        meta: { request_id: 'req-ok', timestamp: '2026-01-01T00:00:00Z' },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
    const parsed = await parseSuccessEnvelope<{ count: number }>(okRes);
    expect(parsed.data?.count).toBe(2);

    const empty = await parseSuccessEnvelope<null>(
      new Response(null, { status: 204, headers: { 'X-Request-ID': 'req-204' } }),
    );
    expect(empty.success).toBe(true);
    expect(empty.meta.request_id).toBe('req-204');

    const bad = new Response(
      JSON.stringify({
        error: { code: 'FORBIDDEN', message: 'Denied' },
        meta: { request_id: 'req-403' },
      }),
      { status: 403, headers: { 'Content-Type': 'application/json' } },
    );
    await expect(parseSuccessEnvelope(bad)).rejects.toBeInstanceOf(APIClientError);
    await expect(
      parseSuccessEnvelope(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    ).rejects.toMatchObject({ code: 'INVALID_API_RESPONSE' });
  });

  it('wraps network errors and honors default base URL', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('offline'));
    await expect(executeFetchWithTimeout('http://example.test', {}, 5000)).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
    expect(resolveApiBaseUrl()).toBe('http://localhost:8000/api/v1');
  });
});
