# 🏦 Core Banking Latency & Throughput Blueprint

<p align="center">
  <a href="#-versão-em-português">🇧🇷 Português (PT-BR)</a> •
  <a href="#-english-version">🇺🇸 English (EN)</a>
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

## 🇧🇷 Versão em Português

### 🎯 Visão Executiva

Este blueprint apresenta uma arquitetura completa de **Sistemas Críticos / Core Banking** projetada para engenharia de **Latência (P95/P99 SLO)**, **Vazão (Throughput/TPS)**, **Observabilidade Distribuída** e **Resiliência sob Estresse**.

O projeto reproduz um ciclo real de **Incident Response & Performance Engineering** dividido em 4 estágios progressivos:

1. **Medição (`Lab 01`):** Testes de carga com `k6` e detecção de violação de SLO (`P99 > 200ms`).
2. **Diagnóstico (`Lab 02`):** Distributed Tracing ponta a ponta com `OpenTelemetry` + `Jaeger` e análise de plano de execução com `EXPLAIN ANALYZE` no `PostgreSQL 16`.
3. **Otimização (`Lab 03`):** Indexação B-Tree composta seletiva e padrão `Cache-Aside` em memória com `Redis 7`.
4. **Blindagem (`Lab 04`):** Dimensionamento de pool (`HikariCP` starvation vs. tuning) e defesa de borda com `Rate Limiting (Token Bucket)`.

---

### 🚀 Inicialização Rápida (Codespaces ou Docker Compose)

O ambiente é 100% containerizado e pronto para execução no **GitHub Codespaces** (Linux x86_64, 2 vCPUs, 8 GB RAM) ou localmente com Docker:

```bash
# Subir toda a stack (API, PostgreSQL, Redis, Jaeger, Prometheus e Grafana)
docker compose up -d --build

# Verificar saúde dos contêineres
docker compose ps
```

#### Smoke Test Rápido
```bash
# Health check da API
curl -i http://localhost:8080/health

# Consulta de saldo (rota leve < 5ms)
curl -i http://localhost:8080/api/v1/contas/1001/saldo

# Primeiro teste de carga k6
k6 run scripts/lab1a.js
```

---

### 🧪 Roteiros de Laboratório (PBL)

| Módulo | Laboratório | Foco Técnico | Script `k6` | Guia |
| :--- | :--- | :--- | :--- | :--- |
| **01. Medição** | Lab 01A | Primeiro voo com `k6` e métricas base | `scripts/lab1a.js` | [Lab 01A](labs/lab01a-k6-primeiro-voo/Lab%2001A%20-%20Roteiro%20Aluno.md) |
| **01. Medição** | Lab 01B | Carga concorrente e violação de SLO (`P99`) | `scripts/lab1b.js` | [Lab 01B](labs/lab01b-baseline-slo/Lab%2001B%20-%20Roteiro%20Aluno.md) |
| **02. Diagnóstico** | Lab 02A | Tracing distribuído com `OTel` & `Jaeger` | `scripts/lab1b.js` | [Lab 02A](labs/lab02a-tracing-jaeger/Lab%2002A%20-%20Roteiro%20Aluno.md) |
| **02. Diagnóstico** | Lab 02B | Causa-raiz no PostgreSQL (`EXPLAIN ANALYZE`) | — | [Lab 02B](labs/lab02b-explain-postgresql/Lab%2002B%20-%20Roteiro%20Aluno.md) |
| **03. Otimização** | Lab 03A | Índice composto `(conta_id, data_transacao)` | `scripts/lab3a.js` | [Lab 03A](labs/lab03a-indices-postgresql/Lab%2003A%20-%20Roteiro%20Aluno.md) |
| **03. Otimização** | Lab 03B | Padrão `Cache-Aside` com `Redis 7` | `scripts/lab3b.js` | [Lab 03B](labs/lab03b-cache-redis/Lab%2003B%20-%20Roteiro%20Aluno.md) |
| **04. Blindagem** | Lab 04A | Saturação e tuning de pool `HikariCP` | `scripts/lab4a.js` | [Lab 04A](labs/lab04a-pool-hikaricp/Lab%2004A%20-%20Roteiro%20Aluno.md) |
| **04. Blindagem** | Lab 04B | Defesa de borda (`Token Bucket` Rate Limit) | `scripts/lab4b.js` | [Lab 04B](labs/lab04b-rate-limiting/Lab%2004B%20-%20Roteiro%20Aluno.md) |

---

### 🗺️ Mapa de Portas e Serviços

| Serviço | Porta | Papel na Arquitetura |
| :--- | :---: | :--- |
| **Core Banking API (Spring Boot 3)** | `8080` | Microsserviço Java 21 (`/health`, `/saldo`, `/extrato`, `/transferencias`) |
| **Grafana** | `3000` | Dashboards em tempo real (TPS, P50/P95/P99, HikariCP, Cache Hit) |
| **Jaeger UI** | `16686` | Distributed Tracing ponta a ponta (waterfall de spans OTLP) |
| **Prometheus** | `9090` | Coleta contínua de métricas dimensionais (scrape a cada 2s) |
| **PostgreSQL 16** | `5432` | Persistência relacional populada com 150k+ transações |
| **Redis 7** | `6379` | Cache em memória de baixa latência (`Cache-Aside`) |

---

### 📂 Estrutura do Repositório

```text
├── app/                   # Microsserviço Spring Boot 3 (com.rafaelmatsuyama.corebanking)
├── assets/                # Diagrama de arquitetura 16:9
├── db/                    # Schema e seed inicial do PostgreSQL (150k+ transações)
├── labs/                  # 8 roteiros práticos (Lab 01A a Lab 04B)
├── scripts/               # Cenários de carga em JavaScript para o k6
└── telemetria/            # Prometheus scrape config e dashboards Grafana
```

---

## 🇺🇸 English Version

### 🎯 Executive Overview

This blueprint showcases a production-style **Core Banking / Mission-Critical Architecture** engineered for **Tail Latency (P95/P99 SLO)**, **High Throughput (TPS)**, **Distributed Observability**, and **Resilience under Load**.

It walks through a complete **Incident Response & Performance Engineering** lifecycle across 4 progressive stages:

1. **Measurement (`Lab 01`):** `k6` load generation and SLO breach detection (`P99 > 200ms`).
2. **Diagnostics (`Lab 02`):** End-to-end distributed tracing via `OpenTelemetry` + `Jaeger` and query plan inspection using `EXPLAIN ANALYZE` on `PostgreSQL 16`.
3. **Optimization (`Lab 03`):** Selective composite B-Tree indexing and in-memory `Cache-Aside` with `Redis 7`.
4. **Hardening (`Lab 04`):** `HikariCP` connection pool sizing (starvation vs. tuning) and edge protection with `Token Bucket Rate Limiting`.

---

### 🚀 Quick Start (GitHub Codespaces or Local Docker)

The environment is fully containerized for **GitHub Codespaces** (Linux x86_64, 2 vCPUs, 8 GB RAM) or local Docker Compose:

```bash
# Start the full stack (API, PostgreSQL, Redis, Jaeger, Prometheus, Grafana)
docker compose up -d --build

# Check container health
docker compose ps
```

#### Quick Smoke Test
```bash
# API health check
curl -i http://localhost:8080/health

# Lightweight balance lookup (< 5ms)
curl -i http://localhost:8080/api/v1/contas/1001/saldo

# Run baseline k6 load test
k6 run scripts/lab1a.js
```

---

### 🗺️ Service & Port Matrix

| Service | Port | Architectural Role |
| :--- | :---: | :--- |
| **Core Banking API (Spring Boot 3)** | `8080` | Java 21 microservice (`/health`, `/saldo`, `/extrato`, `/transferencias`) |
| **Grafana** | `3000` | Real-time observability dashboards (TPS, P50/P95/P99, HikariCP) |
| **Jaeger UI** | `16686` | End-to-end distributed tracing (OTLP span waterfall) |
| **Prometheus** | `9090` | Dimensional metrics scraping (2s interval) |
| **PostgreSQL 16** | `5432` | Relational store seeded with 150k+ transactions |
| **Redis 7** | `6379` | Sub-millisecond in-memory `Cache-Aside` store |

---

### 📄 License

Licensed under the terms in [LICENSE](LICENSE). Copyright © Rafael Matsuyama.
