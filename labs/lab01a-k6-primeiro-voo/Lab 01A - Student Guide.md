# Lab 01A - First Flight with k6 and Performance Metrics

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** Grafana k6 CLI, Docker Compose, Spring Boot 3 (Java 21)  
**Duration:** 35 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Spin up and validate the containerized banking API infrastructure via `docker compose`.
2. Execute load tests scripted as code using **Grafana k6**.
3. Read and critically interpret the tabular metrics output in the terminal: TPS (`http_reqs`), virtual users (`vus`), average, median (P50), P90, and P95 (`http_req_duration`).
4. Recognize why tests restricted to ultra-lightweight routes (`/health` and `/balance`) create a false sense of security.

---

## 📋 Prerequisites & Materials

* Active GitHub Codespaces at the root of the `core-banking-latency-throughput-blueprint` repository.
* Integrated bash terminal open.
* Repository files:
  * `docker-compose.yml`: Definition of infrastructure and application services.
  * `scripts/lab1a.js`: Declarative lightweight k6 load test script in JavaScript.

---

## 🚀 Guided Step-by-Step

### Step 1: Navigate to the Working Directory
In the Codespaces terminal, make sure you are located at the project root:

```bash
pwd
# Expected output: /workspaces/core-banking-latency-throughput-blueprint
```

Navigate to the lab directory:
```bash
cd labs/lab01a-k6-primeiro-voo
```

---

### Step 2: Initialize the Container Stack
Start all supporting services (PostgreSQL, Redis, Jaeger, Prometheus, Grafana, and the Core Banking API) in the background from the root:

```bash
docker compose -f ../../docker-compose.yml up -d
```

Wait for the containers to be created and verify that all of them are in the `Up` (or `healthy`) state:

```bash
docker compose -f ../../docker-compose.yml ps
```

*Expected output:*
```text
NAME                     IMAGE                      STATUS
banking-api              banking-api:latest         Up (healthy)
banking-postgres         postgres:16-alpine         Up
banking-redis            redis:7-alpine             Up
telemetry-jaeger         jaegertracing/all-in-one   Up
telemetry-prometheus     prom/prometheus:latest     Up
telemetry-grafana        grafana/grafana:latest     Up
```

---

### Step 3: Manually Test the Banking API (`Smoke Test`)
Before stressing the application, send manual requests via `curl` to confirm that the endpoints respond with HTTP 200:

1. Health check:
   ```bash
   curl -i http://localhost:8080/health
   ```
   *Expected output:* `HTTP/1.1 200 OK` with `{"status":"UP"}`.

2. Simulated account balance lookup:
   ```bash
   curl -i http://localhost:8080/api/v1/accounts/1001/balance
   ```
   *Expected output:* `HTTP/1.1 200 OK` with a payload containing `account: 1001` and `balance`.

---

### Step 4: Inspect the k6 Script (`scripts/lab1a.js`)
View the declarative test script we will execute:

```bash
cat ../../scripts/lab1a.js
```

Observe the anatomy of the script:
* **`options`:** Defines the test intensity (10 Virtual Users - `vus: 10` for 30 seconds - `duration: '30s'`).
* **`default function()`:** The flow executed continuously in a loop by each VU, calling `/health` and `/api/v1/accounts/1001/balance` with a 100ms think time (`sleep(0.1)`).

---

### Step 5: Execute the First Load Test Flight with k6
Trigger the load test from the terminal:

```bash
k6 run ../../scripts/lab1a.js
```

k6 will display a progress bar during the 30-second execution.

---

### Step 6: Interpret the Metrics Summary in the Terminal
Upon completion, k6 prints a detailed summary table. Locate the following key metrics:

```text
     ✓ status is 200

     checks.........................: 100.00% ✓ 2400      ✗ 0   
     data_received..................: 580 kB  19 kB/s
     data_sent......................: 210 kB  7.0 kB/s
     http_req_blocked...............: avg=18.4µs  min=1.2µs  med=4.1µs   max=1.8ms   p(90)=9.2µs   p(95)=12.1µs
     http_req_connecting............: avg=2.1µs   min=0s     med=0s      max=620µs   p(90)=0s      p(95)=0s    
   ✓ http_req_duration..............: avg=3.82ms  min=1.1ms  med=2.91ms  max=42.1ms  p(90)=6.1ms   p(95)=8.4ms 
     http_req_failed................: 0.00%   ✓ 0         ✗ 2400
     http_reqs......................: 2400    80.00/s
     vus............................: 10      min=10      max=10
```

#### 🔍 How to read each indicator:
1. **`http_reqs (TPS / Throughput):`** Total number of requests and the rate per second (e.g., `80.00/s`).
2. **`http_req_duration (Latency):`**
   * `avg` (Average): Mean response time (~3.8ms).
   * `med` (Median / P50): 50% of requests were served in up to ~2.9ms.
   * `p(90)` and `p(95)`: 90th and 95th percentiles. 95% of queries took less than 8.4ms.
3. **`http_req_failed:`** Percentage of HTTP errors (must be strictly `0.00%`).

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] The `docker compose` stack is healthy with all containers running.
* [x] The k6 test executed without network failures (`http_req_failed: 0.00%`).
* [x] The `/balance` route responded with stable `http_req_duration` in the low-millisecond range (< 15ms at P95).
* [x] Individual validation completed in the terminal with recorded metrics: **average TPS**, **P50**, and **P95** (voluntary sharing with squad peers in chat).

---

## 🧹 Cleanup

Since we will use the same infrastructure in **Lab 01B**, **do not tear down the containers**.  
Simply return to the labs root directory:

```bash
cd ..
```

---

## 💡 Bonus Challenges (For Advanced Students)

If you finished the guided section ahead of schedule, try implementing a **smooth load ramp (Stages)** in your environment:

1. Create a copy of the k6 script:
   ```bash
   cp ../../scripts/lab1a.js ./lab1a-rampa.js
   ```
2. Edit `lab1a-rampa.js` replacing the `options` block with:
   ```javascript
   export const options = {
     stages: [
       { duration: '10s', target: 20 }, // Ramp up to 20 VUs in 10s
       { duration: '20s', target: 50 }, // Hold 50 VUs for 20s
       { duration: '10s', target: 0 },  // Ramp down smoothly to 0
     ],
   };
   ```
3. Run the ramped test:
   ```bash
   k6 run lab1a-rampa.js
   ```
4. Observe in the terminal how throughput and latency behave during the 50-VU peak phase.
