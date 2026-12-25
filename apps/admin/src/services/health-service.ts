import { getAdminApiBaseUrl } from './api-client';

export interface BackendHealth {
  status: string;
  application: string;
  version: string;
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  const response = await fetch(`${getAdminApiBaseUrl()}/health`, {
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error('Backend health check failed.');
  }

  return response.json() as Promise<BackendHealth>;
}
