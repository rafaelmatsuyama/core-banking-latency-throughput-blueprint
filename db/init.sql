-- =====================================================================
-- DATABASE: Simulated Core Banking (Latency & Throughput Blueprint)
-- =====================================================================

CREATE TABLE IF NOT EXISTS accounts (
    id BIGINT PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL UNIQUE,
    holder_name VARCHAR(100) NOT NULL,
    balance NUMERIC(15,2) NOT NULL DEFAULT 1000.00,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- NOTE (INTENTIONAL EDUCATIONAL DESIGN):
-- The transactions table does NOT have a composite index on (account_id, transaction_date).
-- This forces PostgreSQL to perform a Sequential Scan (Full Table Scan)
-- on statement queries, producing the P99 long tail (Lab 01B / Lab 02B).
CREATE TABLE IF NOT EXISTS transactions (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL,
    type VARCHAR(30) NOT NULL,
    amount NUMERIC(15,2) NOT NULL,
    description VARCHAR(255) NOT NULL,
    transaction_date TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 1. ACCOUNT SEED: 100 corporate accounts (1001 to 1100)
INSERT INTO accounts (id, account_number, holder_name, balance, created_at)
SELECT 
    i,
    '000' || i,
    'Account Holder ' || i,
    (1500.00 + (i % 200) * 25.50)::NUMERIC(15,2),
    NOW() - INTERVAL '90 days'
FROM generate_series(1001, 1100) AS i
ON CONFLICT (id) DO NOTHING;

-- 2. TRANSACTION SEED: 150,000 historical records
-- The 150k record volume ensures enough table size (~25MB) to trigger
-- disk I/O bottlenecks and Sequential Scans under concurrent k6 load.
INSERT INTO transactions (account_id, type, amount, description, transaction_date)
SELECT 
    1001 + (floor(random() * 100))::BIGINT,
    CASE 
        WHEN random() < 0.4 THEN 'INSTANT_PAYMENT_IN'
        WHEN random() < 0.7 THEN 'BILL_PAYMENT'
        ELSE 'WIRE_TRANSFER'
    END,
    (random() * 850.00 + 5.00)::NUMERIC(15,2),
    'Automated banking transaction ref #' || s,
    NOW() - (random() * INTERVAL '90 days')
FROM generate_series(1, 150000) AS s;
