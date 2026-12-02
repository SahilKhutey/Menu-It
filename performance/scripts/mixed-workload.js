import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL;
const SLUG = __ENV.TEST_RESTAURANT_SLUG;
const TOKEN = __ENV.TEST_TOKEN;

if (!BASE_URL || !SLUG) {
  throw new Error('BASE_URL and TEST_RESTAURANT_SLUG are required');
}

export const options = {
  scenarios: {
    public_browsing: {
      executor: 'constant-vus',
      vus: 10,
      duration: '3m',
      exec: 'browseStorefront',
    },
    analytics_reads: {
      executor: 'constant-vus',
      vus: 2,
      duration: '3m',
      exec: 'readAnalytics',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{endpoint:public_storefront_read}': ['p(95)<500'],
    'http_req_duration{endpoint:analytics_overview}': ['p(95)<2000'],
  },
};

export function browseStorefront() {
  const res = http.get(`${BASE_URL}/api/v1/public/storefront/${SLUG}`, {
    headers: { Accept: 'application/json' },
    tags: { endpoint: 'public_storefront_read' },
  });
  check(res, { 'storefront 2xx': (r) => r.status >= 200 && r.status < 300 });
  sleep(1);
}

export function readAnalytics() {
  if (!TOKEN) {
    sleep(1);
    return;
  }
  const res = http.get(`${BASE_URL}/api/v1/restaurant/analytics/overview`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' },
    tags: { endpoint: 'analytics_overview' },
  });
  check(res, { 'analytics 2xx': (r) => r.status >= 200 && r.status < 300 });
  sleep(2);
}
