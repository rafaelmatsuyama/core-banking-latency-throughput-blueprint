import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Rate } from 'k6/metrics';

// =====================================================================
// LAB 04B: Edge Protection with Rate Limiting (Token Bucket)
// =====================================================================
// Goal: Subject the API to a 100-VU avalanche to demonstrate core banking
// protection:
// 1. In-quota traffic: HTTP 200 OK (< 2ms).
// 2. Excess traffic: HTTP 429 Too Many Requests (< 1ms).
// =====================================================================

const acceptedRequests = new Counter('http_requests_accepted_200');
const rateLimitedRequests = new Counter('http_requests_rate_limited_429');
const rateLimitedRatio = new Rate('rate_limited_ratio');

export const options = {
  vus: 100,
  duration: '30s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // Authorized requests (200) must maintain healthy latency
    'http_req_duration{status:200}': ['p(99)<50'],
    // Confirm rate limiting actively protects the edge
    'rate_limited_ratio': ['rate>0.20'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const accountId = Math.floor(Math.random() * 100) + 1001; // Accounts 1001 to 1100

  const res = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/statement`, {
    tags: { name: 'statement' },
  });

  const isAccepted = res.status === 200;
  const isRateLimited = res.status === 429;

  check(res, {
    'status is 200 (OK) or 429 (Rate Limited)': (r) => r.status === 200 || r.status === 429,
    'retry-after header present on 429': (r) => r.status !== 429 || r.headers['Retry-After'] !== undefined,
  });

  if (isAccepted) {
    acceptedRequests.add(1);
    rateLimitedRatio.add(0);
  } else if (isRateLimited) {
    rateLimitedRequests.add(1);
    rateLimitedRatio.add(1);
  }

  sleep(0.02); // Aggressive 20ms think time
}
