import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL;
const BRANCH_ID = __ENV.TEST_BRANCH_ID;
const TOKEN = __ENV.TEST_TOKEN;

if (!BASE_URL || !BRANCH_ID || !TOKEN) {
  throw new Error('BASE_URL, TEST_BRANCH_ID, and TEST_TOKEN are required');
}

export const options = {
  scenarios: {
    cart_flow: {
      executor: 'constant-vus',
      vus: 3,
      duration: '2m',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<800'],
  },
};

export default function () {
  const headers = {
    Authorization: `Bearer ${TOKEN}`,
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const cartRes = http.post(`${BASE_URL}/api/v1/carts`, JSON.stringify({ branch_id: BRANCH_ID }), {
    headers,
    tags: { endpoint: 'cart_create' },
  });

  check(cartRes, {
    'cart create succeeded': (r) => r.status >= 200 && r.status < 300,
  });

  sleep(1);
}
