import {
  APIClientError,
  buildJsonHeaders,
  createRequestId,
  executeFetchWithTimeout,
  parseSuccessEnvelope,
  throwResponseError,
  type BaseAPIRequestOptions,
} from '@menu-it/api-client';
import type { APIResponse } from '@menu-it/shared-types';
import { apiConfig } from '@/config/api.config';

export { APIClientError, createRequestId };

export interface APIRequestOptions extends BaseAPIRequestOptions {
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

  const isAuthOrPublic = path.startsWith('/auth/') || path.startsWith('/public/');
  const resolvedToken =
    token ??
    (!skipAuth && !isAuthOrPublic ? (authContextResolver.getToken?.() ?? undefined) : undefined);

  const headers = buildJsonHeaders({
    headers: customHeaders,
    idempotencyKey,
    token: resolvedToken,
    body: restInit.body,
  });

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

  const url = path.startsWith('http') ? path : `${apiConfig.baseUrl}${path}`;
  const effectiveTimeout = timeoutMs ?? apiConfig.timeoutMs;
  const response = await executeFetchWithTimeout(
    url,
    {
      ...restInit,
      headers,
    },
    effectiveTimeout,
  );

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
  return parseSuccessEnvelope<T>(response);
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
