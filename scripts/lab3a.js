import http from 'k6/http';
import { check, sleep } from 'k6';

// =====================================================================
// LAB 03A: Post-Indexing Performance Validation in PostgreSQL
// =====================================================================
// Goal: Verify that with the composite index (account_id, transaction_date DESC),
// the statement endpoint meets the banking SLO of P99 < 200ms.
// =====================================================================

export const options = {
  vus: 25,
  duration: '35s',
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    // Formal banking SLO threshold: P99 < 200ms
    'http_req_duration{name:statement}': ['p(99)<200'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';

export default function () {
  const rand = Math.random();
  const accountId = Math.floor(Math.random() * 100) + 1001; // Accounts 1001 to 1100

  if (rand < 0.65) {
    // 65% traffic: Fast balance lookup
    const resBalance = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/balance`, {
      tags: { name: 'balance' },
    });
    check(resBalance, {
      'balance status is 200': (r) => r.status === 200,
    });
  } else if (rand < 0.90) {
    // 25% traffic: Statement lookup (PostgreSQL Index Scan)
    const resStatement = http.get(`${BASE_URL}/api/v1/accounts/${accountId}/statement`, {
      tags: { name: 'statement' },
    });
    check(resStatement, {
      'statement status is 200': (r) => r.status === 200,
    });
  } else {
    // 10% traffic: Transfer write transaction (with index)
    const payload = JSON.stringify({
      sourceAccount: accountId,
      destinationAccount: 2000,
      amount: 25.0,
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
