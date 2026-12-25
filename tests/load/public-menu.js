import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [
    { duration: "2m", target: 10 },
    { duration: "5m", target: 50 },
    { duration: "5m", target: 100 },
    { duration: "2m", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

const BASE_URL = __ENV.BASE_URL || "http://localhost:8000";
const MENU_PATH = __ENV.MENU_PATH || "/api/v1/public/storefront/pilot-bistro";

export default function () {
  const response = http.get(`${BASE_URL}${MENU_PATH}`);
  check(response, {
    "menu responds successfully": (r) => r.status === 200,
    "menu response has content": (r) => Boolean(r.body && r.body.length > 0),
  });
  sleep(1);
}
