export const apiConfig = {
  baseUrl:
    process.env.API_BASE_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    'http://localhost:8000/api/v1',
  timeoutMs: 15_000,
} as const;
