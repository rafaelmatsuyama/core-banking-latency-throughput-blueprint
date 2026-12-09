import http from 'k6/http';
import { check, sleep } from 'k6';

// =====================================================================
// LAB 04A: Connection Pool Exhaustion Diagnostics (HikariCP Starvation)
// =====================================================================
// Goal: Subject the Banking API to 40 concurrent VUs under a throttled pool
// (maximum-pool-size = 2) and diagnose P99 spikes caused by pool queuing.
// =====================================================================

export const options = {
  vus: 40,
  duration: '35s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // Integrity threshold: evaluate P99 impact under starvation
    'http_req_duration{name:statement}': ['p(99)<200'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const rand = Math.random();
  const accountId = Math.floor(Math.random() * 100) + 1001; // Accounts 1001 to 1100

  if (rand < 0.60) {
    // 60% traffic: Statement query (requires DB connection)
    const resStatement = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/statement`, {
      tags: { name: 'statement' },
    });
    check(resStatement, {
      'statement status is 200': (r) => r.status === 200,
    });
  } else if (rand < 0.85) {
    // 25% traffic: Balance lookup
    const resBalance = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/balance`, {
      tags: { name: 'balance' },
    });
    check(resBalance, {
      'balance status is 200': (r) => r.status === 200,
    });
  } else {
    // 15% traffic: Transfer (transactional write)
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

  sleep(0.05); // 50ms think time
}
