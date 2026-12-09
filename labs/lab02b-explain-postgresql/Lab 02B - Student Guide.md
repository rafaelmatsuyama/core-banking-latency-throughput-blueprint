# Lab 02B - Database Root-Cause Diagnosis with EXPLAIN ANALYZE

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces / Local Docker (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** PostgreSQL 16, psql CLI, Grafana (port 3000), Prometheus  
**Duration:** 35 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Correlate the banking API TPS and saturation curves in **Grafana** with the database query duration metric.
2. Connect interactively to the **PostgreSQL 16** client (`psql`) inside the database container.
3. Understand the practical difference between `EXPLAIN` (theoretical plan estimated by the query planner) and `EXPLAIN ANALYZE` (actual execution with timing and row count measurements).
4. Identify the critical **Sequential Scan (`Seq Scan on transactions`)** operator and diagnose massive row discarding (`Rows Removed by Filter`).
5. Quantify disk I/O impact and memory page consumption using `EXPLAIN (ANALYZE, BUFFERS)`.
6. Finalize the definitive technical root-cause diagnosis of the latency incident tracked since Module 01.

---

## 📋 Prerequisites & Materials

* Core Banking stack containers active and healthy (initialized in the previous steps).
* Bash terminal open in Codespaces or on your local machine.
* Web browser pointing to Grafana (`http://localhost:3000` | username: `admin` / password: `admin`).
* `transactions` table populated with 150,000 records in the `banking_db` database.

---

## 🚀 Guided Step-by-Step

### Step 1: Navigate to the Working Directory
In the terminal, ensure you are positioned inside this lab's directory:

```bash
cd labs/lab02b-explain-postgresql
```

---

### Step 2: Visual Metrics Correlation in Grafana
Before accessing the database, observe how the bottleneck manifests in the operational dashboard:

1. Open in your browser:
   * **Codespaces:** Open the **Ports** tab in VS Code and click the globe icon on port **3000**.
   * **Local / Docker:** Navigate directly to `http://localhost:3000`.
2. Log in with username `admin` and password `admin`.
3. Navigate to the **Core Banking - Visão de Performance** dashboard:
   * Observe the **Database Query Duration** panel: during load tests, while indexed routes (`/balance`) maintain sub-millisecond latency, the `/statement` route pushes database execution time into hundreds of milliseconds.
   * Observe the **HikariCP Connections** panel: active connections remain blocked waiting for the database response, causing request queuing in the application.

---

### Step 3: Connect to the Interactive PostgreSQL Console
Access the `psql` client directly inside the relational database container:

```bash
docker exec -it banking-postgres psql -U postgres -d banking_db
```

*Expected verification:* The terminal will display the interactive PostgreSQL prompt:
```text
psql (16.x)
Type "help" for help.

banking_db=#
```

---

### Step 4: Audit the Volume of the Transactions Table
Check the total number of records stored in the `transactions` table:

```sql
SELECT count(*) FROM transactions;
```

*Expected output:*
```text
 count  
--------
 150000
(1 row)
```

> [!NOTE]
> The test database was intentionally seeded with **150,000 historical transactions**. This volume (~25 MB) is enough to overload sequential reads without exhausting the lab environment's memory.

---

### Step 5: Run Theoretical EXPLAIN vs. Actual EXPLAIN ANALYZE

PostgreSQL offers two fundamental modes for inspecting query plans:

#### 1. Theoretical Plan (`EXPLAIN`):
The query planner only estimates computational cost based on table statistics (`pg_statistic`), **without executing the query**:

```sql
EXPLAIN
SELECT * FROM transactions 
WHERE account_id = 1001 
ORDER BY transaction_date DESC 
LIMIT 20;
```

Notice that it displays an estimated cost (`cost=0.00..3285.00`), but **there are no actual timings in milliseconds**, because the query did not run on the engine.

#### 2. Actual Execution with Timing (`EXPLAIN ANALYZE`):
This command actually executes the query on the PostgreSQL engine, timing every node in the execution tree:

```sql
EXPLAIN ANALYZE
SELECT * FROM transactions 
WHERE account_id = 1001 
ORDER BY transaction_date DESC 
LIMIT 20;
```

---

### Step 6: Dissecting the Query Planner Output

Analyze the execution tree returned in the terminal:

```text
                                                        QUERY PLAN                                                         
---------------------------------------------------------------------------------------------------------------------------
 Limit  (cost=3285.50..3285.55 rows=20 width=78) (actual time=38.120..38.125 rows=20 loops=1)
   ->  Sort  (cost=3285.50..3289.25 rows=1500 width=78) (actual time=38.118..38.121 rows=20 loops=1)
         Sort Key: transaction_date DESC
         Sort Method: top-N heapsort  Memory: 27kB
         ->  Seq Scan on transactions  (cost=0.00..3225.00 rows=1500 width=78) (actual time=0.025..36.850 rows=1480 loops=1)
               Filter: (account_id = 1001)
               Rows Removed by Filter: 148520
 Planning Time: 0.185 ms
 Execution Time: 38.165 ms
```

#### 🔍 Decoding the critical indicators:
1. **`Seq Scan on transactions` (Sequential Scan):** The database found no index on the `account_id` column. Consequently, it was forced to scan the entire table from the first to the last physical data block.
2. **`Rows Removed by Filter: 148520` (Massive Discarding):**
   * To locate roughly 1,480 transactions for account 1001 and return the 20 most recent ones, PostgreSQL had to read and **discard over 148,000 rows from memory on every single request**!
3. **Load Test Multiplication (k6):**
   * In an isolated request, this discarding consumes ~38ms.
   * When 25 virtual users fire this same query concurrently in k6, the database must read and discard millions of rows per second, saturating CPUs and pushing response times **above 600ms**!

---

### Step 7: The Engineering Verdict
The root cause investigated since Module 01 is now mathematically proven:
* **Problem:** Missing index on the `account_id` column in the `transactions` table.
* **Symptom:** Sequential Scan reading and discarding ~150k records per query.
* **Impact:** Banking SLO breach ($P99 > 600\text{ms}$).
* **Definitive Fix:** Create a composite index on `(account_id, transaction_date DESC)` to turn the `Seq Scan` into a surgical `Index Scan` (covered in **Lab 03A**).

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] Interactive connection to PostgreSQL was successfully established on the `banking_db` database.
* [x] The 150,000-row count in the `transactions` table was verified.
* [x] The `EXPLAIN ANALYZE` command was executed on the statement query for account 1001.
* [x] The `Seq Scan on transactions` operator and the `Rows Removed by Filter` metric (> 140,000 rows) were located and recorded.
* [x] The correlation between row discarding in Postgres and the SLO violation in k6 was understood.

---

## 🧹 Cleanup

To exit the interactive PostgreSQL client and return to the bash terminal:

```sql
\q
```

Return to the labs root directory:

```bash
cd ..
```

---

## 💡 Bonus Challenges (For Advanced Students)

If you finished the plan analysis ahead of schedule, explore these advanced memory and cost audits:

### Challenge 1: Memory and Disk Audit with `EXPLAIN (ANALYZE, BUFFERS)`
In PostgreSQL, the `BUFFERS` option audits exactly how many 8 KB pages were read from disk versus served from the memory cache (*Shared Buffers*).

1. Inside `psql`, execute:
   ```sql
   EXPLAIN (ANALYZE, BUFFERS)
   SELECT * FROM transactions 
   WHERE account_id = 1001 
   ORDER BY transaction_date DESC 
   LIMIT 20;
   ```
2. Inspect the buffers line in the execution plan:
   ```text
   Buffers: shared hit=975 read=250
   ```
   * **`shared hit`:** Blocks found directly in PostgreSQL RAM.
   * **`shared read`:** Blocks that PostgreSQL had to fetch physically from disk/SSD.
   * Notice the astronomical volume of blocks processed just to retrieve 20 rows!

### Challenge 2: Previewing the Module 03 Fix (Index Simulation)
Want to see what happens in Module 03 once we apply the proper relational index?

1. Create a temporary index in `psql`:
   ```sql
   CREATE INDEX idx_temp_statement ON transactions (account_id, transaction_date DESC);
   ```
2. Re-run `EXPLAIN ANALYZE`:
   ```sql
   EXPLAIN ANALYZE
   SELECT * FROM transactions WHERE account_id = 1001 ORDER BY transaction_date DESC LIMIT 20;
   ```
3. Witness the database engineering breakthrough:
   * The `Seq Scan` disappears and is replaced by an **`Index Scan using idx_temp_statement`**.
   * `Execution Time` drops from ~38ms to **under 0.08ms** (more than 400x faster!).
   * `Rows Removed by Filter` becomes **0**!
4. **Drop the temporary index** so you do not invalidate the Module 03 lab environment:
   ```sql
   DROP INDEX idx_temp_statement;
   ```
