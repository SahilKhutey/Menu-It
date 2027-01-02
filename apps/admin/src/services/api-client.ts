import {
  APIClientError,
  buildJsonHeaders,
  createEmptySuccessEnvelope,
  createRequestId,
  executeFetchWithTimeout,
  parseSuccessEnvelope,
  resolveApiBaseUrl,
  type BaseAPIRequestOptions,
} from '@menu-it/api-client';
import type { APIResponse } from '@menu-it/shared-types';

export { APIClientError };

export function getAdminApiBaseUrl(): string {
  return resolveApiBaseUrl(8000, '/api/v1');
}

export function createAdminRequestId(): string {
  return createRequestId('adm');
}

export type APIRequestOptions = BaseAPIRequestOptions;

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

  const headers = buildJsonHeaders(
    {
      headers: customHeaders,
      idempotencyKey,
      token,
      body: restInit.body,
    },
    'adm',
  );

  const url = path.startsWith('http') ? path : `${getAdminApiBaseUrl()}${path}`;
  const response = await executeFetchWithTimeout(
    url,
    {
      ...restInit,
      headers,
      credentials: 'include',
    },
    timeoutMs,
  );

  const responseRequestId = response.headers.get('X-Request-ID');

  if (response.status === 204) {
    return createEmptySuccessEnvelope<T>(responseRequestId);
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

  return parseSuccessEnvelope<T>(response);
}
