# Lab 03B - Implementing and Validating the Cache-Aside Pattern with Redis

**Project:** Core Banking Latency & Throughput Blueprint  
**Environment:** GitHub Codespaces / Local Docker (Linux x86_64, 2 vCPUs, 8 GB RAM)  
**Language & Stack:** Redis 7, redis-cli, Java 21 / Spring Boot 3, Grafana k6, Prometheus, Grafana  
**Duration:** 35 minutes  

---

## 🎯 Lab Objective

Upon completing this lab, you will be able to:
1. Understand the **Cache-Aside (Lazy Loading)** architectural pattern and its primary role in protecting the relational database and accelerating throughput in mission-critical systems.
2. Inspect the enterprise implementation in Java source code (`StatementCacheService.java`), analyzing key lookup flow, JSON serialization, and **TTL (Time-to-Live)** enforcement.
3. Enable the in-memory caching layer in the banking API via a deterministic *Feature Toggle* (`APP_CACHE_ENABLED: "true"`) in the Docker environment without recompilation friction.
4. Connect interactively to the **Redis 7** console (`redis-cli`) to audit in-memory keys (`KEYS *`), track TTL countdown (`TTL statement:1001`), and measure cache hits (`keyspace_hits`).
5. Subject the API to an aggressive load of 40 virtual users with **k6** (`scripts/lab3b.js`), verifying that P99 latency drops to **~1.5ms - 2.5ms** with up to a 10x jump in throughput capacity (TPS).
6. Analyze the risk and mitigations for the **Thundering Herd (Cache Stampede)** phenomenon upon hot key expiration.

---

## 📋 Prerequisites & Materials

* Core Banking infrastructure (PostgreSQL, Redis, Jaeger, Prometheus, Grafana, and API) — initialized in Step 2.
* Composite index created in PostgreSQL during Lab 03A.
* Web browser pointing to Grafana (`http://localhost:3000` | username: `admin` / password: `admin`).

---

## 🚀 Step-by-Step Guide

### Step 1: Navigate to the Working Directory
In the terminal, make sure you are inside this lab's directory:

```bash
cd labs/lab03b-cache-redis
```

---

### Step 2: Infrastructure Startup and Health Check
Before moving to the cache layer, confirm the startup and health of all architecture components:

```bash
# 1. Inicializar os serviços em segundo plano (caso não estejam ativos)
docker compose -f ../../docker-compose.yml up -d

# 2. Auditar o estado operacional dos contêineres
docker compose -f ../../docker-compose.yml ps
```

*Expected validation:*
Ensure that the `banking-api`, `banking-postgres`, `banking-redis`, `telemetry-jaeger`, `telemetry-prometheus`, and `telemetry-grafana` containers are running with status `Up` or `healthy`.

---

### Step 3: Inspect the Cache Architecture in Java Code
Open the file [`app/src/main/java/com/rafaelmatsuyama/corebanking/service/StatementCacheService.java`](../../app/src/main/java/com/rafaelmatsuyama/corebanking/service/StatementCacheService.java) in the VS Code editor.

Observe the canonical mechanics of the **Cache-Aside** pattern:
```java
// 1. Tenta recuperar do Redis (Cache Hit: resposta sub-milissegundo)
String cachedJson = redisTemplate.opsForValue().get(cacheKey);
if (cachedJson != null && !cachedJson.isBlank()) {
    return objectMapper.readValue(cachedJson, new TypeReference<List<Transaction>>() {});
}

// 2. Cache Miss: Busca no banco relacional (PostgreSQL)
List<Transaction> statement = transactionRepository.findByAccountIdOrderByTransactionDateDesc(accountId, PageRequest.of(0, 50));

// 3. Popula a memória do Redis com TTL determinístico de 30 segundos
String json = objectMapper.writeValueAsString(statement);
redisTemplate.opsForValue().set(cacheKey, json, Duration.ofSeconds(ttlSeconds));
```

> [!NOTE]
> **Why serialize as explicit JSON?**
> By using `StringRedisTemplate` with plain JSON instead of Java's default binary serialization, keys and values remain 100% human-readable in `redis-cli` and interoperable across different microservices.

---

### Step 4: Enable Cache-Aside in the Docker Environment
In `docker-compose.yml` (at the repository root), the feature flag control variable is already mapped. Let's enable it in the runtime environment:

In the terminal, return to the repository root:
```bash
cd ../..
```

Restart the banking API service with caching enabled:
```bash
APP_CACHE_ENABLED=true docker compose up -d banking-api
```

*(Execution time: approximately **~3 seconds**, reusing the pre-built image).*

Check the API logs to confirm a successful startup:
```bash
docker compose logs banking-api --tail 15
```

---

### Step 5: Isolated Measurement with curl (Theoretical Limit) and Redis CLI Audit
Before firing heavy concurrency, let's measure end-to-end latency of a single request in the terminal to observe the **theoretical limit** of in-memory acceleration compared directly to the relational database:

```bash
# 1. Primeira chamada: Popula o cache (Cache Miss -> Consulta no PostgreSQL com índice)
curl -o /dev/null -s -w "Cache Miss (Banco): %{time_total}s\n" http://localhost:8080/api/v1/accounts/1001/statement

# 2. Segunda chamada imediata: Lê direto da memória (Cache Hit -> Resposta do Redis)
curl -o /dev/null -s -w "Cache Hit (Redis):  %{time_total}s\n" http://localhost:8080/api/v1/accounts/1001/statement
```

*Expected terminal output:*
```text
Cache Miss (Banco): ~0.020s (20ms - leitura com Index Scan no PostgreSQL)
Cache Hit (Redis):  ~0.004s (4ms - resposta in-memory sub-milissegundo com overhead de rede HTTP)
```

> [!TIP]
> **Theoretical Limit vs. Real Concurrency:**
> A single isolated request responding in **~4ms** over HTTP (and under 1ms of internal Redis processing) represents the ideal physical limit of caching. In the next steps, we will see how high concurrency and shared resources challenge this limit.

Next, connect interactively to the Redis console:

```bash
docker exec -it banking-redis redis-cli
```

At the Redis prompt, run the operational audit commands:

1. **List active keys in memory:**
   ```text
   KEYS *
   ```
   *Expected output:* `"statement:1001"`

2. **Inspect the JSON payload stored under the key:**
   ```text
   GET statement:1001
   ```

3. **Check remaining Time-to-Live (TTL):**
   ```text
   TTL statement:1001
   ```
   *Expected output:* An integer between `30` and `1` (indicating the remaining seconds before automatic expiration).

4. **Audit hit statistics (Hits vs. Misses):**
   ```text
   INFO stats
   ```
   *Locate the metrics:* `keyspace_hits` and `keyspace_misses`.

5. Exit the Redis console:
   ```text
   exit
   ```

---

### Step 6: Architecture Provocation — The *Noisy Neighbor* Trap
Many teams assume that adding Redis to one route automatically solves scaling for the entire application. Let's test this hypothesis by subjecting the API to a mixed concurrent load (balance, statement, and transfers simultaneously with 40 VUs and an aggressive 20ms think time):

```bash
k6 run scripts/lab3b-contention.js
```

Observe the console output:
* **Reality Check:** Even with Redis enabled on the statement route and responding in `min = ~970µs`, the statement P99 latency climbs to **~80ms to 90ms**, violating the 20ms threshold!
* **The Million-Dollar Question:** *Why did `/statement` degrade if it is cached in Redis memory?*
* **The Architectural Answer:** Microservices share finite host process resources:
  1. The **HikariCP** connection pool (20 connections).
  2. The **Tomcat** HTTP thread pool.
  3. The shared virtual machine CPU.
  Because 70% of this script's load targeted uncached routes (`/balance` and `/transfers`), generating over **900 req/s**, the relational database drowned and exhausted HikariCP connections. Tomcat threads stalled waiting in the database queue, backing up statement requests at the HTTP layer before they could even reach Redis!
* **The Lesson:** Caching protects the query it serves, but **does not shield the application from shared resource exhaustion caused by *Noisy Neighbors***.

---

### Step 7: Architectural Vindication — Testing the Redis-Shielded Layer
Now let's subject the API to a test focused on the route shielded by the Cache-Aside pattern (100% of traffic directed to in-memory `/statement` with 35 VUs):

```bash
k6 run scripts/lab3b.js
```

Analyze the consolidated k6 output in the terminal:
* **Throughput:** Reaches record levels of **> 750 req/s** (over 27,000 requests processed in 35s with zero failures!).
* **`http_req_duration{name:statement}`:**
  * **P50 (Median):** **`~2.2ms`** (Near-instantaneous in-memory response!)
  * **P90:** `~9.2ms`
  * **P95:** `~13.7ms` (95% of requests under 14ms!)
  * **P99:** `~28ms - 30ms` (even with an initial cold start of 100 misses, the tail is easily absorbed)
* Corporate thresholds (`p(95) < 20ms` and `p(99) < 35ms`) pass cleanly (**[ ✓ ] PASS**).
* Zero PostgreSQL queries: the in-memory layer absorbed 100% of the load!

---

### Step 8: Telemetry Analysis in Grafana & Bridge to Lesson 04
Open your browser to Grafana (`http://localhost:3000` | admin / admin):
1. Open the **Core Banking - Visão de Performance** dashboard.
2. Observe the dramatic contrast between the two experiments:
   * **During `lab3b-contention.js`:** Queue spikes in HikariCP and connection saturation caused by uncached endpoints.
   * **During `lab3b.js`:** The *Database Query Duration* curve collapses to **zero**, proving complete relief for relational persistence and the surgical effectiveness of Cache-Aside.
3. **Bridge to Lesson 04:**
   > *Notice how HikariCP connection contention almost brought down our application even with Redis? In **Lesson 04**, we will dive deep into database connection pool sizing (HikariCP), thread saturation, and backpressure strategies!*

---

## 🧪 Validation & Acceptance Criteria

The lab is considered **successfully completed** when:
* [x] The `StatementCacheService.java` class was inspected in VS Code.
* [x] The banking API was restarted with `APP_CACHE_ENABLED=true`.
* [x] Isolated `curl` measurement verified the theoretical limit (Cache Hit in ~4ms vs. Miss in ~20ms).
* [x] The `statement:1001` key was verified in `redis-cli` with an active `TTL`.
* [x] The contention test (`scripts/lab3b-contention.js`) demonstrated the noisy neighbor trap.
* [x] The official script `scripts/lab3b.js` ran successfully showing P50 at **~2.2ms** and green approval (**PASS**).
* [x] Grafana confirmed PostgreSQL isolation and rest during the cache test.

---

## 🧹 Cleanup

To keep the environment organized after completing the exercises:

```bash
cd labs
```

---

## 💡 Bonus Challenges (For Advanced Students)

If you finished the lab ahead of schedule:

### Challenge 1: The Thundering Herd Phenomenon (Cache Stampede)
1. Connect to `redis-cli` and manually delete the key for account 1001:
   ```text
   DEL statement:1001
   ```
2. Immediately fire a fast burst with k6 targeting exclusively account 1001:
   * Observe that the first request records database latency (~35ms), and all subsequent ones return to ~2ms.
   * Discuss: what if 500 requests arrived at the exact millisecond the key was deleted? How would a **Distributed Lock** or **Key Mutex** protect the database?

### Challenge 2: Active Invalidation on Transactions (PIX)
1. In the `executeTransfer` method in `AccountController.java`, how would you implement cache invalidation for the source account (`redisTemplate.delete("statement:" + dto.getSourceAccount())`) to prevent the account holder from seeing stale balance/statement data after a PIX transfer?
