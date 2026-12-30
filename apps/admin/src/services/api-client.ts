import type { APIErrorDetail, APIResponse, ErrorCode } from '@menu-it/shared-types';

export function getAdminApiBaseUrl(): string {
  const configured = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (configured) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${protocol}//${window.location.hostname}:8000/api/v1`;
  }
  return 'http://localhost:8000/api/v1';
}

export function createAdminRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `adm-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

export interface APIRequestOptions extends RequestInit {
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

let unauthorizedRefreshHandler: (() => Promise<string | null>) | null = null;

export function registerUnauthorizedRefreshHandler(
  handler: (() => Promise<string | null>) | null,
): void {
  unauthorizedRefreshHandler = handler;
}

export async function apiRequest<T>(
  path: string,
  options?: APIRequestOptions,
): Promise<APIResponse<T>> {
  return performApiRequest<T>(path, options, true);
}

async function performApiRequest<T>(
  path: string,
  options: APIRequestOptions | undefined,
  allowRefresh: boolean,
): Promise<APIResponse<T>> {
  const {
    idempotencyKey,
    token,
    timeoutMs = 15_000,
    headers: customHeaders,
    ...restInit
  } = options ?? {};

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  if (!headers['X-Request-ID'] && !headers['X-Request-Id']) {
    headers['X-Request-ID'] = createAdminRequestId();
  }

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (restInit.body && typeof restInit.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const url = path.startsWith('http') ? path : `${getAdminApiBaseUrl()}${path}`;
  const controller = new AbortController();
  const timeoutId = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let response: Response;
  try {
    response = await fetch(url, {
      ...restInit,
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal: restInit.signal ?? controller.signal,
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

  const responseRequestId = response.headers.get('X-Request-ID');

  if (response.status === 204) {
    return {
      success: true,
      data: null,
      error: null,
      meta: {
        request_id: responseRequestId ?? '00000000-0000-0000-0000-000000000000',
        timestamp: new Date().toISOString(),
      },
    };
  }

  if (
    response.status === 401 &&
    allowRefresh &&
    token &&
    unauthorizedRefreshHandler &&
    !path.startsWith('/auth/')
  ) {
    const newToken = await unauthorizedRefreshHandler();
    if (newToken) {
      return performApiRequest<T>(path, { ...options, token: newToken }, false);
    }
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message = payload?.error?.message ?? `API request failed with status ${response.status}.`;
    const code = payload?.error?.code ?? 'API_REQUEST_FAILED';
    const details = payload?.error?.details ?? [];
    const requestId = payload?.meta?.request_id ?? responseRequestId;
    throw new APIClientError(message, response.status, code, requestId, details);
  }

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
