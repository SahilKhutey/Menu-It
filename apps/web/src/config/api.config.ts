function resolveDefaultApiBaseUrl(): string {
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

export const apiConfig = {
  get baseUrl(): string {
    return resolveDefaultApiBaseUrl();
  },
  get publicBaseUrl(): string {
    if (process.env.NEXT_PUBLIC_API_BASE_URL) {
      return process.env.NEXT_PUBLIC_API_BASE_URL;
    }
    return resolveDefaultApiBaseUrl();
  },
  timeoutMs: 15_000,
} as const;
