import http from 'k6/http';
import { check, sleep } from 'k6';

// =====================================================================
// LAB 03B (Part 1): Provocation - The Noisy Neighbor Trap
// =====================================================================
// Educational Goal: Demonstrate that caching statements alone does not
// protect the application when other unprotected endpoints (balance and
// transfers) exhaust shared resources (HikariCP pool, threads, CPU).
// =====================================================================

export const options = {
  vus: 40,
  duration: '35s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // Degradation alert: this threshold intentionally fails under contention
    'http_req_duration{name:statement}': ['p(99)<20'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const rand = Math.random();
  const accountId = Math.floor(Math.random() * 100) + 1001; // Accounts 1001 to 1100

  if (rand < 0.60) {
    // 60% traffic: Balance lookup (hits PostgreSQL directly)
    const resBalance = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/balance`, {
      tags: { name: 'balance' },
    });
    check(resBalance, {
      'balance status is 200': (r) => r.status === 200,
    });
  } else if (rand < 0.90) {
    // 30% traffic: Statement query with Redis Cache-Aside
    const resStatement = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/statement`, {
      tags: { name: 'statement' },
    });
    check(resStatement, {
      'statement status is 200': (r) => r.status === 200,
    });
  } else {
    // 10% traffic: Transfer transaction (PostgreSQL INSERT)
    const payload = JSON.stringify({
      sourceAccount: accountId,
      destinationAccount: 2000,
      amount: 15.0,
    });
    const headers = { 'Content-Type': 'application/json' };
    const resTransfer = http.post(`${BASE_URL}/api/v1/transfers`, payload, {
      headers,
      tags: { name: 'transfers' },
    });
    check(resTransfer, {
      'transfer status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    });
  }

  sleep(0.02); // Aggressive 20ms think time
}
