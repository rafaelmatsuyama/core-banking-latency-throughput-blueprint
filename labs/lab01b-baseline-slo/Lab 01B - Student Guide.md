# Lab 01B - Baseline Measurement and SLO Violation

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** Grafana k6 CLI, Docker Compose, Spring Boot 3, PostgreSQL 16  
**Duration:** 40 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Subject the Banking API to a realistic concurrent load suite covering three core routes: `/balance`, `/statement`, and `/transfers`.
2. Experience firsthand the **fallacy of the arithmetic mean** and how **tail latency** hides severe user experience degradation in core banking.
3. Detect and quantify the formal violation of the **contracted SLO (P99 < 200ms)** on the critical `/statement` endpoint.
4. Fill out your **Individual Diagnostic Sheet** with baseline metrics to guide the root-cause investigation in upcoming modules.

---

## 📋 Prerequisites & Materials

* Core Banking stack containers active and healthy (initialized in Lab 01A).
* Declarative integrated load script: `scripts/lab1b.js`.
* Bash terminal open in Codespaces.

---

## 🚀 Guided Step-by-Step

### Step 1: Navigate to the Lab Directory
Enter the directory corresponding to this hands-on lab:

```bash
cd labs/lab01b-baseline-slo
```

---

### Step 2: Validate the Integrated Load Scenario (`scripts/lab1b.js`)
Inspect the load script that simulates the mixed traffic pattern of banking app customers:

```bash
cat ../../scripts/lab1b.js
```

Notice that this script distributes virtual user calls in a weighted manner:
* **70% of traffic:** Lightweight balance lookups (`/api/v1/accounts/{id}/balance`).
* **20% of traffic:** Statement history queries (`/api/v1/accounts/{id}/statement`).
* **10% of traffic:** Transfer transactions (`/api/v1/transfers`).
* **Concurrency:** 25 Virtual Users (`vus: 25`) for 40 seconds (`duration: '40s'`).

---

### Step 3: Execute the Baseline Load Suite
Trigger the full test against the banking API:

```bash
k6 run ../../scripts/lab1b.js
```

Wait 40 seconds while k6 stresses all three endpoints in parallel.

---

### Step 4: Audit the Discrepancy Across Routes in the Summary
At the end of the test, k6 will display custom tags per endpoint. Examine the table with surgical precision:

```text
     ✓ status is 200

   ┌──────────────────────────────────────────────────────────────────────────────────────────┐
   │ ENDPOINT                       AVG         MED (P50)   P90         P95         P99       │
   ├──────────────────────────────────────────────────────────────────────────────────────────┤
   │ /api/v1/accounts/.../balance   3.1ms       2.4ms       5.2ms       7.1ms       14.2ms    │
   │ /api/v1/transfers              18.4ms      14.2ms      29.8ms      38.4ms      52.0ms    │
   │ /api/v1/accounts/.../statement 420.5ms     380.1ms     560.2ms     680.4ms     890.1ms   │
   └──────────────────────────────────────────────────────────────────────────────────────────┘

   ✓ http_req_duration (GLOBAL)...: avg=88.4ms   med=4.2ms   p(90)=390ms   p(95)=540ms   p(99)=810ms
```

#### 🚨 The Statistical Fallacy in Action:
* Looking at the **global average (`avg = 88.4ms`)** or **global median (`med = 4.2ms`)**, technology leadership would assume the system is flying smoothly.
* However, the **`/statement`** route has its **P99 spiking to ~890ms**, with an average latency of ~420ms.
* **The SLO Contract:** Our agreed SLO for banking queries is **P99 < 200ms**.
* **Preliminary Diagnosis:** The SLO has been **VIOLATED BY MORE THAN 4X**.

---

### Step 5: Complete the Individual Measurement Sheet
Record the numbers measured in your own Codespaces in the diagnostic table below (you may compare your measurements with squad peers in chat):

| Engineering Metric | Measured Value | SLO Target | Status |
| :--- | :---: | :---: | :---: |
| **Global API Throughput (TPS)** | *[Fill in]* req/s | $\ge 50$ req/s | [ ] Met [ ] Violated |
| **`/statement` P50 Latency** | *[Fill in]* ms | $\le 100$ ms | [ ] Met [ ] Violated |
| **`/statement` P99 Latency** | *[Fill in]* ms | $\le 200$ ms | [ ] Met [x] **VIOLATED** |
| **HTTP Error Rate (`http_req_failed`)**| *[Fill in]* % | $0.00\%$ | [ ] Met [ ] Violated |

#### 📝 Engineering Reflection:
Evaluate individually (or exchange impressions with squad peers):  
*"k6 proved mathematically that `/statement` is slow, but can it pinpoint whether the culprit is network I/O, JSON serialization overhead, connection pool contention, or a slow query in PostgreSQL?"*

> **Spoiler:** k6 acts as an "external black box." In **Module 02**, we will use **Distributed Tracing (Jaeger)** and **database `EXPLAIN ANALYZE`** to pop the hood and find the exact line causing the degradation.

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] The integrated `scripts/lab1b.js` suite ran to completion successfully across all 3 routes.
* [x] You collected and confirmed in your terminal the specific P50, P90, and P99 percentiles for the `/statement` endpoint.
* [x] You verified the SLO breach (P99 > 200ms) and completed your individual measurement sheet (sharing the numbers in the team chat).

---

## 🧹 Cleanup

At the end of Module 01 hands-on activities, stop the containers and release Codespaces resources:

```bash
docker compose -f ../../docker-compose.yml down
cd ..
```

---

## 💡 Bonus Challenges (For Advanced Students)

If you want to automate engineering governance as code via **k6 Thresholds** in your Codespaces:

1. Create a copy of the script to add the quality gate:
   ```bash
   cp ../../scripts/lab1b.js ./lab1b-threshold.js
   ```
2. Add the pipeline failure rule to the `options` block in `lab1b-threshold.js`:
   ```javascript
   export const options = {
     vus: 25,
     duration: '30s',
     thresholds: {
       // The pipeline must fail immediately if statement P99 exceeds 200ms
       'http_req_duration{name:statement}': ['p(99)<200'],
     },
   };
   ```
3. Run the script:
   ```bash
   k6 run lab1b-threshold.js
   ```
4. Check the terminal output: k6 will display a red cross (`✗`) on the threshold and return exit code `99` (`echo $?`), demonstrating how a modern CI/CD pipeline blocks degraded deployments before they reach production!
