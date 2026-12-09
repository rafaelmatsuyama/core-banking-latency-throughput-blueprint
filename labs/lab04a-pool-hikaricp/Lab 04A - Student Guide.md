# Lab 04A - Diagnosing Connection Pool Exhaustion in HikariCP (Pool Starvation)

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces / Local Docker (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** Java 21 / Spring Boot 3, HikariCP, PostgreSQL 16, Grafana k6, Prometheus, Grafana  
**Duration:** 35 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Understand the internal mechanics of a **Connection Pool** (HikariCP) and why opening JDBC connections on demand is prohibitive in high-throughput systems.
2. Identify the fundamental difference between **database query execution time** and **application connection acquisition time**.
3. Induce a realistic **Pool Starvation** scenario by intentionally shrinking pool capacity (`maximum-pool-size: 2`) in the Banking API.
4. Subject the API to 40 concurrent virtual users in **k6** (`scripts/lab4a.js`) and observe how tail latency (**P99**) explodes due to thread queuing for free connections.
5. Inspect the **Grafana** dashboard (`http://localhost:3000`) and diagnose critical HikariCP metrics (`hikaricp_connections_pending` and `hikaricp_connections_acquire_seconds`).
6. Apply the canonical empirical PostgreSQL pool sizing formula (`connections = (cores * 2) + disk`) and restore operational stability to the banking API with `maximum-pool-size: 10`.

---

## 📋 Prerequisites & Materials

* Core Banking stack (PostgreSQL, Redis, Jaeger, Prometheus, Grafana, and API) — initialized in Step 2.
* Bash terminal open in Codespaces or on your local machine positioned inside the `labs/` directory.
* Web browser pointing to Grafana (`http://localhost:3000` | username: `admin` / password: `admin`).

---

## 🚀 Step-by-Step Guide

### Step 1: Navigate to the Working Directory
In the terminal, make sure you are inside this lab's directory:

```bash
cd labs/lab04a-pool-hikaricp
```

---

### Step 2: Infrastructure Startup and Health Check
Before starting the test procedures, ensure full startup of all containers in the microservices and observability stack in the background:

```bash
# 1. Inicializar os serviços em segundo plano (caso não estejam ativos)
docker compose -f ../../docker-compose.yml up -d

# 2. Validar o estado operacional de todos os contêineres
docker compose -f ../../docker-compose.yml ps
```

*Expected validation:*  
All 6 architecture services (`banking-api`, `banking-postgres`, `banking-redis`, `telemetry-jaeger`, `telemetry-prometheus`, and `telemetry-grafana`) must report status `Up` or `healthy`. If the API is still warming up, wait a few seconds until the health check responds `UP`:

```bash
curl -s http://localhost:8080/actuator/health | grep UP
```

---

### Step 3: The Mystery of Queue Latency
In Lessons 02 and 03, we optimized PostgreSQL with B-Tree indexes and added Redis caching. The statement query executes in the database in fractions of a millisecond:

```bash
docker exec -it banking-postgres psql -U postgres -d banking_db -c "EXPLAIN ANALYZE SELECT * FROM transactions WHERE account_id = 1001 ORDER BY transaction_date DESC LIMIT 20;"
```

*Finding:* PostgreSQL takes **< 0.1ms** to run this query.  
However, if the application has only **2 connections in the pool** to serve **40 concurrent threads**, 38 threads will remain blocked in application memory waiting for a connection to become free. The client will experience extreme slowness, even with the database running at peak speed!

---

### Step 4: Throttling the Connection Pool (Inducing the Incident)
Let's simulate a common production failure: an undersized pool or one saturated by held connections.  
Restart the `banking-api` container forcing `maximum-pool-size` down to just **2 connections**:

```bash
# 1. Definir pool estrangulado via variáveis de ambiente
export SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=2
export SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=2

# 2. Recriar a API forçando a aplicação das novas variáveis
docker compose -f ../../docker-compose.yml up -d --force-recreate banking-api

# 3. Auditar se as variáveis foram injetadas no contêiner
docker exec -it banking-api env | grep HIKARI
```

Wait 10 seconds for the API to initialize and validate the health check endpoint:

```bash
curl -s http://localhost:8080/actuator/health | grep UP
```

---

### Step 5: Concurrent Load Submission with k6
Now return to the repository root and launch the pool stress test pipeline with **40 concurrent VUs** for 35 seconds:

```bash
cd ../..
k6 run scripts/lab4a.js
```

Observe the tabular output in the k6 console:
* **SLO Threshold (`p(99)<200`):** Will fail with **[ ✗ ] FAIL**!
* **Tail Latency (P99):** `/statement` P99 will jump from ~35ms to **> 800ms to 1,500ms**!
* **Throughput:** Requests per second plummet due to the time threads spend blocked in the queue.

---

### Step 6: Saturation Diagnosis in Grafana
Open your browser to Grafana (`http://localhost:3000` | admin / admin):
1. Open the **Core Banking - Visão de Performance** dashboard.
2. Scroll down to the **HikariCP Connection Pool Metrics** section:
   * **`Active Connections`:** Pinned at the ceiling of `2.0` (100% pool utilization).
   * **`Pending / Waiting Threads`:** Spikes of **15 to 30 queued threads** waiting for connections to be released.
   * **`Connection Acquire Time`:** Average wait time to borrow a connection surges to hundreds of milliseconds.
   * **PostgreSQL CPU Utilization:** The database runs with cold CPU (< 10%), confirming the bottleneck **does not reside in the database**, but at the **application's JDBC infrastructure edge**.

---

### Step 7: Architectural Remediation — Sizing via the Canonical Formula
Blindly increasing the pool to 200 connections creates lock contention and *context switching* on the Postgres CPU.  
Applying the PostgreSQL formula:
$$\text{Pool Size} = (\text{Cores} \times 2) + \text{Spindle} = (2 \times 2) + 1 = 5 \text{ to } 10 \text{ connections}$$

Let's calibrate the API to the ideal size of **10 connections**:

```bash
export SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=10
export SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=5
docker compose -f docker-compose.yml up -d --force-recreate banking-api

# Auditar a configuração ativa no contêiner
docker exec -it banking-api env | grep HIKARI
```

Wait for the API to come up (5 to 10s) and re-run the load test:

```bash
k6 run scripts/lab4a.js
```

*Verdict:*
* The threshold `http_req_duration{name:statement} ... p(99)<200` will return to **[ ✓ ] PASS**!
* Threads acquire immediate connections from the warm pool, zeroing out pending connections and stabilizing P99 latency at **< 40ms**.

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] Reducing the pool to 2 connections was configured and applied to the `banking-api` container.
* [x] The `scripts/lab4a.js` script demonstrated tail latency explosion (P99 > 500ms) caused by queuing.
* [x] `Pending Threads` metrics in Grafana confirmed thread blocking in HikariCP.
* [x] Reconfiguring to 10 connections normalized throughput and restored the banking SLO with k6 passing.

---

## 🧹 Cleanup

To keep your terminal organized, return to the base labs directory:

```bash
cd labs
```

---

## 💡 Bonus Challenges (For Advanced Students)

If you finished the lab ahead of schedule:

### Challenge 1: Saturation with Aggressive Connection Timeout
What happens if a request cannot wait for a connection to free up?
1. Set HikariCP `connection-timeout` to just **1,500ms**:
   ```bash
   export SPRING_DATASOURCE_HIKARI_CONNECTION_TIMEOUT=1500
   docker compose -f docker-compose.yml up -d banking-api
   ```
2. Run `k6 run scripts/lab4a.js` with the throttled pool (`maximum-pool-size=2`).
3. Observe that requests exceeding 1.5s in the queue will receive **HTTP 500 Internal Server Error** with the exception `SQLTransientConnectionException: Connection is not available, request timed out after 1500ms`.

### Challenge 2: Live Connection Audit in PostgreSQL
Connect to `psql` during load test execution and audit active database processes:
```sql
SELECT pid, usename, client_addr, state, query_start, query 
FROM pg_stat_activity 
WHERE datname = 'banking_db' AND state != 'idle';
```
Observe how the number of physical connections established in PostgreSQL accurately reflects HikariCP's `maximum-pool-size`.
