function resolveDefaultApiBaseUrl(): string {
  const configured = process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (configured) {
    return configured;
  }
  if (typeof window !== 'undefined' && window.location?.hostname === '127.0.0.1') {
    return 'http://127.0.0.1:8000/api/v1';
  }
  return 'http://localhost:8000/api/v1';
}

export const apiConfig = {
  get baseUrl(): string {
    return resolveDefaultApiBaseUrl();
  },
  timeoutMs: 15_000,
} as const;
