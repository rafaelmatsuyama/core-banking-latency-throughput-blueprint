import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 25,
  duration: '40s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    'http_req_duration{name:balance}': [],
    'http_req_duration{name:statement}': [],
    'http_req_duration{name:transfers}': [],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const rand = Math.random();
  const accountId = Math.floor(Math.random() * 100) + 1001; // Accounts 1001 to 1100

  if (rand < 0.70) {
    // 70% traffic: Fast balance lookup
    const resBalance = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/balance`, {
      tags: { name: 'balance' },
    });
    check(resBalance, {
      'balance status is 200': (r) => r.status === 200,
    });
  } else if (rand < 0.90) {
    // 20% traffic: Heavy statement query (unindexed -> P99 long tail)
    const resStatement = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/statement`, {
      tags: { name: 'statement' },
    });
    check(resStatement, {
      'statement status is 200': (r) => r.status === 200,
    });
  } else {
    // 10% traffic: Transfer write transaction
    const payload = JSON.stringify({
      sourceAccount: accountId,
      destinationAccount: 2000,
      amount: 50.0,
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
