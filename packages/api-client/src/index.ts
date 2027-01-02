import type { APIErrorDetail, APIResponse, ErrorCode } from '@menu-it/shared-types';

export interface BaseAPIRequestOptions extends RequestInit {
  idempotencyKey?: string;
  token?: string;
  timeoutMs?: number;
}

export class APIClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: ErrorCode | string,
    public readonly requestId?: string | null,
    public readonly details?: APIErrorDetail[],
  ) {
    super(message);
    this.name = 'APIClientError';
  }
}

export function createRequestId(prefix?: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    const id = crypto.randomUUID();
    return prefix ? `${prefix}-${id}` : id;
  }
  const fallback = `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  return prefix ? `${prefix}-${fallback}` : `req-${fallback}`;
}

export function resolveApiBaseUrl(defaultPort = 8000, apiPrefix = '/api/v1'): string {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
    ?.env;
  const configured = env?.API_BASE_URL ?? env?.NEXT_PUBLIC_API_BASE_URL;
  if (configured) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${protocol}//${window.location.hostname}:${defaultPort}${apiPrefix}`;
  }
  return `http://localhost:${defaultPort}${apiPrefix}`;
}

export async function throwResponseError(response: Response): Promise<never> {
  const responseRequestId = response.headers.get('X-Request-ID');
  const payload = await response.json().catch(() => null);
  const message =
    payload?.error?.message ??
    (typeof payload?.detail === 'string' ? payload.detail : undefined) ??
    `API request failed with status ${response.status}.`;
  const code = payload?.error?.code ?? 'API_REQUEST_FAILED';
  const details = payload?.error?.details ?? [];
  const requestId = payload?.meta?.request_id ?? responseRequestId;
  throw new APIClientError(message, response.status, code, requestId, details);
}

export async function executeFetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    return await fetch(url, {
      ...init,
      cache: init.cache ?? 'no-store',
      signal: init.signal ?? controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new APIClientError('Request timed out.', 408, 'REQUEST_TIMEOUT');
    }
    throw new APIClientError(
      err instanceof Error ? err.message : 'Network request failed.',
      0,
      'NETWORK_ERROR',
    );
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

export function createEmptySuccessEnvelope<T>(requestId: string | null): APIResponse<T> {
  return {
    success: true,
    data: null,
    error: null,
    meta: {
      request_id: requestId ?? '00000000-0000-0000-0000-000000000000',
      timestamp: new Date().toISOString(),
    },
  };
}

export async function parseSuccessEnvelope<T>(response: Response): Promise<APIResponse<T>> {
  const responseRequestId = response.headers.get('X-Request-ID');
  if (response.status === 204) {
    return createEmptySuccessEnvelope<T>(responseRequestId);
  }
  if (!response.ok) {
    return throwResponseError(response);
  }
  const payload = await response.json().catch(() => null);
  if (!payload || typeof payload.success !== 'boolean' || payload.success !== true) {
    throw new APIClientError(
      'The API returned an unexpected or malformed response envelope.',
      response.status,
      'INVALID_API_RESPONSE',
      responseRequestId,
    );
  }
  return payload as APIResponse<T>;
}

export function buildJsonHeaders(
  options: Pick<BaseAPIRequestOptions, 'idempotencyKey' | 'token' | 'headers' | 'body'>,
  requestIdPrefix?: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!headers['X-Request-ID'] && !headers['X-Request-Id']) {
    headers['X-Request-ID'] = createRequestId(requestIdPrefix);
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }
  if (options.token && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.body && typeof options.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}
