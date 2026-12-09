import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10,
  duration: '30s',
  thresholds: {
    http_req_failed: ['rate<0.01'], // Less than 1% error rate
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  // 1. API health check
  const resHealth = http.get(`${BASE_URL}/health`, {
    tags: { name: 'health' },
  });
  check(resHealth, {
    'health status is 200': (r) => r.status === 200,
  });

  // 2. Balance lookup (lightweight PK route)
  const resBalance = http.get(`${BASE_URL}/api/v1/accounts/1001/balance`, {
    tags: { name: 'balance' },
  });
  check(resBalance, {
    'balance status is 200': (r) => r.status === 200,
  });

  sleep(0.1); // 100ms think time
}
