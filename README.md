# 🏦 Core Banking Latency & Throughput Blueprint

<p align="center">
  <a href="https://codespaces.new/rafaelmatsuyama/core-banking-latency-throughput-blueprint">
    <img src="https://github.com/codespaces/badge.svg" alt="Open in GitHub Codespaces" />
  </a>
</p>

<p align="center">
  <img src="assets/architectural_flow.jpg" alt="Core Banking Latency & Throughput Architecture" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white" alt="Java 21" />
  <img src="https://img.shields.io/badge/Spring_Boot-3.3-6DB33F?style=flat-square&logo=springboot&logoColor=white" alt="Spring Boot 3.3" />
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis 7" />
  <img src="https://img.shields.io/badge/OpenTelemetry-OTLP-000000?style=flat-square&logo=opentelemetry&logoColor=white" alt="OpenTelemetry" />
  <img src="https://img.shields.io/badge/k6-Load_Testing-7D64FF?style=flat-square&logo=k6&logoColor=white" alt="k6" />
</p>

---

## 🎯 Executive Overview

This blueprint showcases a production-style **Core Banking / Mission-Critical Architecture** engineered for **Tail Latency (P95/P99 SLO)**, **High Throughput (TPS)**, **Distributed Observability**, and **Resilience under Load**.

It walks through a complete **Incident Response & Performance Engineering** lifecycle across 4 progressive stages:

1. **Measurement (`Lab 01`):** `k6` load generation and SLO breach detection (`P99 > 200ms`).
2. **Diagnostics (`Lab 02`):** End-to-end distributed tracing via `OpenTelemetry` + `Jaeger` and query plan inspection using `EXPLAIN ANALYZE` on `PostgreSQL 16`.
3. **Optimization (`Lab 03`):** Selective composite B-Tree indexing and in-memory `Cache-Aside` with `Redis 7`.
4. **Hardening (`Lab 04`):** `HikariCP` connection pool sizing (starvation vs. tuning) and edge protection with `Token Bucket Rate Limiting`.

---

## 🚀 Quick Start (GitHub Codespaces or Local Docker)

The environment is fully containerized and preconfigured for **GitHub Codespaces** (4 vCPUs / 16 GB RAM recommended) or local Docker Compose:

```bash
# Start the full stack (API, PostgreSQL, Redis, Jaeger, Prometheus, Grafana)
docker compose up -d --build

# Check container health
docker compose ps
```

### Quick Smoke Test

```bash
# API health check
curl -i http://localhost:8080/actuator/health

# Lightweight balance lookup (< 5ms)
curl -i http://localhost:8080/api/v1/accounts/1001/balance

# Run baseline k6 load test
k6 run scripts/lab1a.js
```

---

## 🧪 Hands-On Lab Modules (Bilingual Guides)

| Module | Lab | Technical Focus | `k6` Script | Guides (`EN` / `PT-BR`) |
| :--- | :--- | :--- | :--- | :--- |
| **01. Measurement** | Lab 01A | First flight with `k6` & baseline metrics | `scripts/lab1a.js` | [🇺🇸 EN](labs/lab01a-k6-primeiro-voo/Lab%2001A%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab01a-k6-primeiro-voo/Lab%2001A%20-%20Roteiro%20Aluno.md) |
| **01. Measurement** | Lab 01B | Concurrent load & `P99` SLO breach | `scripts/lab1b.js` | [🇺🇸 EN](labs/lab01b-baseline-slo/Lab%2001B%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab01b-baseline-slo/Lab%2001B%20-%20Roteiro%20Aluno.md) |
| **02. Diagnostics** | Lab 02A | Distributed tracing with `OTel` & `Jaeger` | `scripts/lab1b.js` | [🇺🇸 EN](labs/lab02a-tracing-jaeger/Lab%2002A%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab02a-tracing-jaeger/Lab%2002A%20-%20Roteiro%20Aluno.md) |
| **02. Diagnostics** | Lab 02B | PostgreSQL root-cause (`EXPLAIN ANALYZE`) | — | [🇺🇸 EN](labs/lab02b-explain-postgresql/Lab%2002B%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab02b-explain-postgresql/Lab%2002B%20-%20Roteiro%20Aluno.md) |
| **03. Optimization** | Lab 03A | Composite index `(account_id, transaction_date)` | `scripts/lab3a.js` | [🇺🇸 EN](labs/lab03a-indices-postgresql/Lab%2003A%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab03a-indices-postgresql/Lab%2003A%20-%20Roteiro%20Aluno.md) |
| **03. Optimization** | Lab 03B | `Cache-Aside` pattern with `Redis 7` | `scripts/lab3b.js` | [🇺🇸 EN](labs/lab03b-cache-redis/Lab%2003B%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab03b-cache-redis/Lab%2003B%20-%20Roteiro%20Aluno.md) |
| **04. Hardening** | Lab 04A | `HikariCP` pool starvation & tuning | `scripts/lab4a.js` | [🇺🇸 EN](labs/lab04a-pool-hikaricp/Lab%2004A%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab04a-pool-hikaricp/Lab%2004A%20-%20Roteiro%20Aluno.md) |
| **04. Hardening** | Lab 04B | Edge protection (`Token Bucket` Rate Limit) | `scripts/lab4b.js` | [🇺🇸 EN](labs/lab04b-rate-limiting/Lab%2004B%20-%20Student%20Guide.md) • [🇧🇷 PT-BR](labs/lab04b-rate-limiting/Lab%2004B%20-%20Roteiro%20Aluno.md) |

---

## 🗺️ Service & Port Matrix

| Service | Port | Architectural Role |
| :--- | :---: | :--- |
| **Core Banking API (Spring Boot 3)** | `8080` | Java 21 microservice (`/actuator/health`, `/balance`, `/statement`, `/transfers`) |
| **Grafana** | `3000` | Real-time observability dashboards (TPS, P50/P95/P99, HikariCP, Cache Hit) |
| **Jaeger UI** | `16686` | End-to-end distributed tracing (OTLP span waterfall) |
| **Prometheus** | `9090` | Dimensional metrics scraping (2s interval) |
| **PostgreSQL 16** | `5432` | Relational store seeded with 150k+ transactions |
| **Redis 7** | `6379` | Sub-millisecond in-memory `Cache-Aside` store |

---

## 📂 Repository Structure

```text
├── .devcontainer/         # GitHub Codespaces configuration (Java 21 + Docker + k6)
├── app/                   # Spring Boot 3 microservice (com.rafaelmatsuyama.corebanking)
├── assets/                # 16:9 architecture diagram
├── db/                    # PostgreSQL schema and initial seed (150k+ transactions)
├── labs/                  # 8 bilingual hands-on lab guides (Lab 01A to Lab 04B)
├── scripts/               # k6 load testing scenarios in JavaScript
└── telemetry/             # Prometheus scrape config and Grafana dashboards
```

---

## 📄 License

Licensed under the terms in [LICENSE](LICENSE). Copyright © Rafael Matsuyama.
