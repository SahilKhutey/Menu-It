import type { APIErrorDetail, APIResponse, ErrorCode } from '@menu-it/shared-types';
import { apiConfig } from '@/config/api.config';

export interface APIRequestOptions extends RequestInit {
  idempotencyKey?: string;
  token?: string;
  timeoutMs?: number;
  skipAuth?: boolean;
  _retryAfterRefresh?: boolean;
}

export interface ApiAuthContextResolver {
  getToken?: () => string | null;
  getOrganizationId?: () => string | null;
  refreshToken?: () => Promise<string | null>;
}

let authContextResolver: ApiAuthContextResolver = {};

export function registerApiAuthContext(partial: Partial<ApiAuthContextResolver>): void {
  authContextResolver = { ...authContextResolver, ...partial };
}

export function clearApiAuthContext(): void {
  authContextResolver = {};
}

export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function shouldAttachOrganizationHeader(path: string): boolean {
  const clean = path.startsWith('http') ? new URL(path).pathname : path;
  return (
    clean.startsWith('/restaurants') ||
    clean.startsWith('/menus') ||
    clean.startsWith('/categories') ||
    clean.startsWith('/products') ||
    clean.startsWith('/variant-groups') ||
    clean.startsWith('/addon-groups') ||
    clean.startsWith('/branches') ||
    clean.startsWith('/restaurant/') ||
    clean.startsWith('/engagement/') ||
    clean.startsWith('/roles') ||
    clean.startsWith('/permissions') ||
    clean.startsWith('/kitchen') ||
    clean.startsWith('/orders') ||
    clean.startsWith('/tables') ||
    clean.startsWith('/table-operations/') ||
    clean.startsWith('/floors') ||
    clean.startsWith('/reservations') ||
    clean.startsWith('/payments') ||
    clean.startsWith('/billing')
  );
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

async function throwResponseError(response: Response): Promise<never> {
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

export async function apiRawRequest(path: string, options?: APIRequestOptions): Promise<Response> {
  const {
    idempotencyKey,
    token,
    timeoutMs,
    skipAuth,
    _retryAfterRefresh,
    headers: customHeaders,
    ...restInit
  } = options ?? {};

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(customHeaders as Record<string, string>),
  };

  if (!headers['X-Request-ID'] && !headers['X-Request-Id']) {
    headers['X-Request-ID'] = createRequestId();
  }

  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const isAuthOrPublic = path.startsWith('/auth/') || path.startsWith('/public/');
  const resolvedToken =
    token ??
    (!skipAuth && !isAuthOrPublic ? (authContextResolver.getToken?.() ?? undefined) : undefined);

  if (resolvedToken && !headers['Authorization']) {
    headers['Authorization'] = `Bearer ${resolvedToken}`;
  }

  if (
    !skipAuth &&
    !headers['X-Organization-ID'] &&
    !headers['X-Organization-Id'] &&
    shouldAttachOrganizationHeader(path)
  ) {
    const orgId = authContextResolver.getOrganizationId?.();
    if (orgId) {
      headers['X-Organization-ID'] = orgId;
    }
  }

  if (restInit.body && typeof restInit.body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const url = path.startsWith('http') ? path : `${apiConfig.baseUrl}${path}`;
  const controller = new AbortController();
  const effectiveTimeout = timeoutMs ?? apiConfig.timeoutMs;
  const timeoutId =
    effectiveTimeout > 0 ? setTimeout(() => controller.abort(), effectiveTimeout) : null;

  let response: Response;
  try {
    response = await fetch(url, {
      ...restInit,
      headers,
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

  if (
    response.status === 401 &&
    !skipAuth &&
    !isAuthOrPublic &&
    !_retryAfterRefresh &&
    authContextResolver.refreshToken
  ) {
    const refreshed = await authContextResolver.refreshToken().catch(() => null);
    if (refreshed) {
      return apiRawRequest(path, {
        ...options,
        token: refreshed,
        _retryAfterRefresh: true,
      });
    }
  }

  return response;
}

export async function apiRequest<T>(
  path: string,
  options?: APIRequestOptions,
): Promise<APIResponse<T>> {
  const response = await apiRawRequest(path, options);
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

export async function apiTextRequest(path: string, options?: APIRequestOptions): Promise<string> {
  const response = await apiRawRequest(path, {
    ...options,
    headers: {
      Accept: 'text/plain, text/csv, image/svg+xml, */*',
      ...(options?.headers as Record<string, string>),
    },
  });
  if (!response.ok) {
    return throwResponseError(response);
  }
  return response.text();
}

export async function apiBlobRequest(path: string, options?: APIRequestOptions): Promise<Blob> {
  const response = await apiRawRequest(path, {
    ...options,
    headers: {
      Accept: 'image/png, image/svg+xml, application/octet-stream, */*',
      ...(options?.headers as Record<string, string>),
    },
  });
  if (!response.ok) {
    return throwResponseError(response);
  }
  return response.blob();
}
