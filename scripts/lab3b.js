import http from 'k6/http';
import { check, sleep } from 'k6';

// =====================================================================
// LAB 03B (Part 2): Validation of the Shielded Cache Layer (Redis)
// =====================================================================
// Goal: Verify that with 100% of traffic routed through Redis Cache-Aside,
// latency drops to sub-millisecond/low-ms (~2ms to 4ms), PostgreSQL stays
// idle, and throughput reaches peak capacity.
// =====================================================================

export const options = {
  vus: 35,
  duration: '35s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // With Redis Cache active across 100% of traffic, P95 < 20ms and P99 < 35ms
    'http_req_duration{name:statement}': ['p(95)<20', 'p(99)<35'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const accountId = Math.floor(Math.random() * 100) + 1001; // Accounts 1001 to 1100

  // 100% traffic: Statement query with Redis Cache-Aside (In-Memory)
  const resStatement = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/statement`, {
    tags: { name: 'statement' },
  });

  check(resStatement, {
    'statement status is 200': (r) => r.status === 200,
  });

  sleep(0.04); // 40ms think time
}
