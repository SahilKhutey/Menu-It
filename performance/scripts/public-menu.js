import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL;
const SLUG = __ENV.TEST_RESTAURANT_SLUG;

if (!BASE_URL || !SLUG) {
  throw new Error('BASE_URL and TEST_RESTAURANT_SLUG are required');
}

export const options = {
  scenarios: {
    public_menu_reads: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '1m', target: 5 },
        { duration: '3m', target: 10 },
        { duration: '2m', target: 20 },
        { duration: '1m', target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

export default function () {
  const response = http.get(`${BASE_URL}/api/v1/public/storefront/${SLUG}`, {
    headers: { Accept: 'application/json' },
    tags: { endpoint: 'public_storefront_read' },
  });

  check(response, {
    'menu request returned 2xx': (r) => r.status >= 200 && r.status < 300,
    'menu response is JSON': (r) => (r.headers['Content-Type'] || '').includes('application/json'),
    'menu response is not empty': (r) => Boolean(r.body && r.body.length > 0),
  });

  sleep(1);
}
