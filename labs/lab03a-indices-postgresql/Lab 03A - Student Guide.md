# Lab 03A - Persistence Tuning with Selective Indexing in PostgreSQL

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces / Local Docker (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** PostgreSQL 16, psql CLI, Grafana k6, Prometheus, Grafana  
**Duration:** 35 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Understand how a **B-Tree** index works and apply the **Leftmost Prefix** principle when designing composite indexes.
2. Create an optimized composite index (`idx_transactions_account_date`) in PostgreSQL covering both the filter clause (`account_id`) and the sort clause (`transaction_date DESC`).
3. Run `EXPLAIN ANALYZE` and verify the replacement of the expensive `Seq Scan` with a surgical **`Index Scan`**, reducing discarded rows to **zero**.
4. Execute a formal load test suite using **k6** (`scripts/lab3a.js`) and confirm that the statement endpoint P99 latency drops from **> 600ms to ~35ms**, meeting the corporate SLO (< 200ms).
5. Understand the engineering trade-off between exponential read acceleration (`SELECT`) and tree rebalancing overhead during write operations (`INSERT`).

---

## 📋 Prerequisites & Materials

* Core Banking stack (PostgreSQL, Redis, Jaeger, Prometheus, Grafana, and API) — initialized in Step 2.
* Bash terminal open in Codespaces or on your local machine positioned inside the `labs/` directory.
* `transactions` table populated with 150,000 records in the `banking_db` database.
* Web browser pointing to Grafana (`http://localhost:3000` | username: `admin` / password: `admin`).

---

## 🚀 Step-by-Step Guide

### Step 1: Navigate to the Working Directory
In the terminal, make sure you are inside this lab's directory:

```bash
cd labs/lab03a-indices-postgresql
```

---

### Step 2: Infrastructure Startup and Health Check
Before starting the tuning procedures, ensure full startup and operational health of all containers in the microservices and observability stack:

```bash
# 1. Inicializar os serviços em segundo plano (caso não estejam ativos)
docker compose -f ../../docker-compose.yml up -d

# 2. Validar o estado operacional dos contêineres
docker compose -f ../../docker-compose.yml ps
```

*Expected validation:*
All architecture services (`banking-api`, `banking-postgres`, `banking-redis`, `telemetry-jaeger`, `telemetry-prometheus`, and `telemetry-grafana`) must report status `Up` or `healthy`.

---

### Step 3: Revisit the Pain of an Unindexed Query
In Lesson 02, we discovered that the statement query discarded ~148,500 rows on every lookup. Let's access `psql` to inspect the current state:

```bash
docker exec -it banking-postgres psql -U postgres -d banking_db
```

Run the execution plan for the statement query:

```sql
EXPLAIN ANALYZE
SELECT * FROM transactions 
WHERE account_id = 1001 
ORDER BY transaction_date DESC 
LIMIT 20;
```

*Expected verification:*
* Operator: `Seq Scan on transactions`
* `Rows Removed by Filter`: ~148,500 rows
* `Execution Time`: ~35ms to 40ms per isolated single request.

---

### Step 4: Create the Composite Index in PostgreSQL
Now let's apply the database engineering fix. We will create an index covering `account_id` and `transaction_date DESC`:

```sql
CREATE INDEX idx_transactions_account_date ON transactions (account_id, transaction_date DESC);
```

*Why is this index ideal for this query?*
1. **`account_id` (Filter):** Allows the B-Tree to descend directly to the block holding only transactions for account 1001.
2. **`transaction_date DESC` (Sort):** Tuples in the index are already physically ordered from newest to oldest. PostgreSQL avoids the computational cost of in-memory sorting (`Sort / top-N heapsort`).

---

### Step 5: Audit the New Execution Plan with EXPLAIN ANALYZE
Re-run the exact same SQL statement with the index active:

```sql
EXPLAIN ANALYZE
SELECT * FROM transactions 
WHERE account_id = 1001 
ORDER BY transaction_date DESC 
LIMIT 20;
```

*Expected output:*
```text
                                                             QUERY PLAN                                                              
--------------------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=0.42..3.85 rows=20 width=78) (actual time=0.038..0.052 rows=20 loops=1)
   ->  Index Scan using idx_transactions_account_date on transactions  (cost=0.42..258.12 rows=1505 width=78) (actual time=0.036..0.048 rows=20 loops=1)
         Index Cond: (account_id = 1001)
 Planning Time: 0.142 ms
 Execution Time: 0.071 ms
```

#### 🔍 What changed radically:
1. **`Seq Scan` became `Index Scan`:** The database no longer scans 150,000 records; it jumps straight to the index leaf nodes.
2. **`Rows Removed by Filter` disappeared:** Discarded rows dropped from 148,520 to **0**!
3. **Execution Time:** Dropped from ~38ms to **~0.07ms (more than 400x faster!)**.

---

### Step 6: Exit PostgreSQL and Test Under Concurrent Load (k6)
Exit the interactive console:

```sql
\q
```

Now return to the repository root to run the load test suite with 25 concurrent virtual users:

```bash
cd ../..
k6 run scripts/lab3a.js
```

Observe the tabular output in the k6 console:
* The threshold `http_req_duration{name:statement} ... p(99)<200` will show **[ ✓ ] PASS**!
* The statement **P99 percentile now measures ~35ms to 60ms** (with a median of **~9ms** and overall throughput jumping to **> 400 req/s**, eliminating the > 600ms to 850ms baseline long tail!).
* The banking SLO is formally restored.

---

### Step 7: Visual Correlation and Stabilization in Grafana
Open your browser to Grafana (`http://localhost:3000` | admin / admin):
1. Open the **Core Banking - Visão de Performance** dashboard.
2. Evaluate the consolidated operational metrics against the incident history:
   * **Baseline Recap (Lesson 01 - Without Index):** In the initial measurement (Lab 01B), the statement route critically violated the banking SLO, recording **P99 between 600ms and 850ms** due to a *Sequential Scan* across 150,000 tuples in PostgreSQL.
   * **Current State (Lesson 03 - Post-Indexing):** Observe in the panel that the statement P99 latency curve now runs on a flat, predictable plateau of **~35ms to 60ms** (with a surgical median at **~9ms**), eliminating the long tail and comfortably meeting the corporate SLO (**< 200ms**).
   * **Database Query Duration:** Persistence time dropped to fractions of a millisecond, freeing pool connections and stabilizing API throughput.

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] The composite index `idx_transactions_account_date` has been successfully created in the `banking_db` database.
* [x] The `EXPLAIN ANALYZE` command confirmed the `Index Scan` operator with execution time < 0.1ms.
* [x] The `scripts/lab3a.js` script ran successfully with zero HTTP errors.
* [x] The SLO threshold (`p(99) < 200ms`) passed with green status in the terminal.
* [x] The latency curve in Grafana (`http://localhost:3000`) confirmed stabilization of the `/statement` route.

---

## 🧹 Cleanup

To keep your terminal organized, if you are at the repository root, return to the base labs directory:

```bash
cd labs
```

*(Note: Keep the index created, as it will serve as the solid foundation for Lab 03B).*

---

## 💡 Bonus Challenges (For Advanced Students)

If you finished the lab ahead of schedule:

### Challenge 1: Evaluating Write Overhead (Index Trade-off)
Indexes accelerate reads, but require maintenance on every `INSERT`. Let's measure this:
1. Inspect the storage size occupied by the index on the table:
   ```sql
   SELECT pg_size_pretty(pg_relation_size('idx_transactions_account_date')) AS index_size;
   ```
2. Fire 100 sequential write requests against the `/api/v1/transfers` route and time the insertion duration.
3. Ask yourself: if we had 10 indexes on this same table, what would happen to PIX transaction throughput?

### Challenge 2: Inspecting B-Tree Page Hits
Run the query with buffer statistics in `psql`:
```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM transactions WHERE account_id = 1001 ORDER BY transaction_date DESC LIMIT 20;
```
Notice how `Buffers: shared hit` dropped from hundreds of blocks down to just **3 to 4 8 KB blocks**!
