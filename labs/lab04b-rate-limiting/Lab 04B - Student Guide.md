# Lab 04B - Edge Defense with Rate Limiting and Throttling (Token Bucket)

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces / Local Docker (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** Java 21 / Spring Boot 3, Token Bucket Filter, Grafana k6, Prometheus, Grafana  
**Duration:** 35 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Understand how the **Token Bucket** algorithm works and why *boundary defense* is the mandatory final link of resilience in banking systems.
2. Identify the dangers of **request avalanches (*thundering herd / traffic spikes*)**, which can degrade the database and exhaust the connection pool even in heavily optimized systems.
3. Enable the **Rate Limiting** mechanism via environment variable (`APP_RATELIMIT_ENABLED=true`) in the Banking API without modifying source code.
4. Subject the API to a massive burst of **100 concurrent virtual users** with **k6** (`scripts/lab4b.js`).
5. Verify that requests within quota are served with excellence (**HTTP 200** in < 2ms) while excess requests are surgically shed in sub-milliseconds with **HTTP 429 Too Many Requests** and a `Retry-After` header.
6. Observe in **Grafana** (`http://localhost:3000`) how edge defense keeps PostgreSQL CPU cold and protects the HikariCP connection pool against *cascading failure*.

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
cd labs/lab04b-rate-limiting
```

---

### Step 2: Infrastructure Startup and Health Check
Before starting the tests, ensure full startup of all containers in the stack:

```bash
# 1. Subir toda a infraestrutura em segundo plano
docker compose -f ../../docker-compose.yml up -d

# 2. Validar o estado operacional dos 6 contêineres
docker compose -f ../../docker-compose.yml ps
```

*Expected validation:*  
All services must report status `Up` or `healthy`. Validate the health check response:

```bash
curl -s http://localhost:8080/actuator/health | grep UP
```

---

### Step 3: The Traffic Avalanche Dilemma
In previous lessons, we optimized queries with indexes (Lesson 03A), enabled Redis caching (Lesson 03B), and calibrated HikariCP (Lesson 04A).  
However, what happens if a partner with an infinite-loop bug or a stress attack fires **1,000 requests per second** against the API?  
Without edge rate control, the system will attempt to process everything, causing destructive contention, queuing, and eventual service outage.

---

### Step 4: Activating Edge Defense (Token Bucket)
Let's turn on the API's Rate Limiting filter, configuring a ceiling of **50 allowed requests with continuous refill**:

```bash
# 1. Ativar o mecanismo de Rate Limiting e definir a capacidade do bucket
export APP_RATELIMIT_ENABLED=true
export APP_RATELIMIT_CAPACITY=50
export APP_RATELIMIT_REFILL_RATE=50

# 2. Recriar a API aplicando a nova parametrização
docker compose -f ../../docker-compose.yml up -d --force-recreate banking-api

# 3. Auditar se a variável foi injetada no contêiner
docker exec -it banking-api env | grep RATELIMIT
```

Wait 10 seconds for the API to finish initializing and validate that the endpoint responds normally:

```bash
curl -i http://localhost:8080/api/v1/accounts/1001/balance
```

*Expected validation:* Response `HTTP/1.1 200 OK`.

---

### Step 5: Aggressive Burst Submission with k6
Now return to the repository root to launch a massive stress run with **100 concurrent VUs** for 30 seconds:

```bash
cd ../..
k6 run scripts/lab4b.js
```

Observe the tabular output in the k6 console:
* **Threshold `http_req_duration{status:200}`:** Passed with **[ ✓ ] PASS** (latency for authorized requests remains ultra-low, P99 < 50ms)!
* **Threshold `rate_limited_ratio`:** Passed with **[ ✓ ] PASS** (over 20% of excess calls were blocked at the edge).
* **Checks:**
  * `✓ status is 200 (OK) or 429 (Rate Limited)`: 100% compliance!
  * `✓ retry-after header present on 429`: 100% compliance!

---

### Step 6: Dissecting the HTTP 429 Protection Response
In the terminal, fire a rapid burst with `curl` to inspect the control headers returned when the bucket drains:

```bash
for i in {1..70}; do curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8080/api/v1/accounts/1001/statement; done | sort | uniq -c
```

*Typical output:*
```text
50 200
20 429
```

Send one verbose request to inspect the rejection payload:

```bash
curl -i http://localhost:8080/api/v1/accounts/1001/statement
```

*Returned Headers and Body:*
```http
HTTP/1.1 429 Too Many Requests
Retry-After: 1
X-RateLimit-Limit: 50
X-RateLimit-Remaining: 0
Content-Type: application/json

{"status":429,"error":"Too Many Requests","message":"Rate limit exceeded. Retry in 1 second."}
```

---

### Step 7: Protection Telemetry in Grafana
Open your browser to Grafana (`http://localhost:3000` | admin / admin):
1. Open the **Core Banking - Visão de Performance** dashboard.
2. Evaluate system metrics under the 100-VU burst:
   * **Throughput:** The API comfortably serves the contracted quota and drops excess traffic in fractions of a millisecond.
   * **HikariCP Active Connections:** Remains low and controlled (< 5 connections), because calls blocked by the Rate Limiter **never even touch the DataSource**.
   * **PostgreSQL CPU Utilization:** The database doesn't even notice the external avalanche, operating with cold consumption (< 10%).

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] The `APP_RATELIMIT_ENABLED=true` variable was configured and applied to the `banking-api` container.
* [x] The `scripts/lab4b.js` script ran with 100 VUs showing both `HTTP 200` and `HTTP 429` responses.
* [x] The latency threshold for accepted calls (`p(99) < 50ms`) passed cleanly.
* [x] The `Retry-After: 1` header was verified on 429 responses.
* [x] Grafana confirmed protection of PostgreSQL and the HikariCP pool against collapse from excessive traffic.

---

## 🧹 Cleanup

To wrap up the lab and restore the API to its default unrestricted state:

```bash
export APP_RATELIMIT_ENABLED=false
docker compose up -d --force-recreate banking-api
cd labs
```

---

## 💡 Bonus Challenges (For Advanced Students)

If you finished the lab ahead of schedule:

### Challenge 1: Fine-Tuning the Refill Rate (Throughput Shaping)
Try reconfiguring the API with a smaller burst bucket (e.g., 20 tokens) and a smooth refill rate of 10 tokens per second:
```bash
export APP_RATELIMIT_ENABLED=true
export APP_RATELIMIT_CAPACITY=20
export APP_RATELIMIT_REFILL_RATE=10
docker compose up -d --force-recreate banking-api
```
Re-run `k6 run scripts/lab4b.js` and observe how the rejection ratio increases, ensuring maximum stability in minimal-infrastructure environments.

### Challenge 2: Distributed Rate Limiting with Redis
Currently the filter runs in local JVM memory. In an architecture with 10 API instances behind a Load Balancer, how do you ensure the global 50 req/s limit is shared across all nodes?
*Architectural research:* Evaluate using atomic `INCR` with `EXPIRE` in Redis or the Redis Rate Limiter module via Lua scripting for centralized control.
