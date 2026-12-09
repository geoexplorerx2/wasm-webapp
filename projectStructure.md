# smart_platform — Project Structure & Runbook

Regional multi-tenant Webhook Management Platform. Inbound ingestion with signature
verification, asynchronous outbound delivery with retries/backoff/dead-lettering,
idempotency, and one-click replay — backed by MySQL (source of truth), Redis
(queues/rate-limit/idempotency), MinIO (payload offload), and a C++/WASM compute
module for SHA-256 / HMAC-SHA256.

---

## 1. Directory schematic

```
wasm-webapp/
├── app/                              # Next.js App Router
│   └── api/
│       ├── compute/route.ts          # (existing) WASM demo endpoint
│       └── webhooks/
│           └── [endpointKey]/route.ts  # POST /api/webhooks/:endpointKey  (ingest)
│
├── src/                              # backend (SOLID layers)
│   ├── config.ts                     # env-driven configuration
│   ├── bootstrap.ts                  # composition root (wires adapters → use cases)
│   │
│   ├── lib/                          # framework-free helpers
│   │   ├── uuid.ts                   # UUIDv7 + BINARY(16) <-> hex
│   │   ├── datetime.ts               # UTC DATETIME(6) strings
│   │   └── errors.ts                 # typed AppError hierarchy
│   │
│   ├── domain/                       # ① DOMAIN — pure, no dependencies
│   │   ├── entities.ts               # 10 entities (camelCase ↔ schema)
│   │   ├── value-objects.ts          # RetryPolicy, RateLimit, QuotaLimits + defaults
│   │   └── ports/                    # Dependency-Inversion seams (interfaces)
│   │       ├── repositories.ts       # 10 repository interfaces
│   │       ├── compute.ts            # ComputeAdapter (WASM seam)
│   │       └── infrastructure.ts     # PayloadStorage, Idempotency, RateLimiter, Queue, Clock, Logger
│   │
│   ├── infrastructure/               # ② ADAPTERS — implement the ports
│   │   ├── db/                       # dedicated database layer
│   │   │   ├── connection.ts         # mysql2 pool (dateStrings:true, UTC)
│   │   │   └── repositories/         # MySQL repositories (10)
│   │   │       ├── plan.repository.ts
│   │   │       ├── tenant.repository.ts
│   │   │       ├── api-key.repository.ts
│   │   │       ├── endpoint.repository.ts
│   │   │       ├── destination.repository.ts
│   │   │       ├── subscription.repository.ts
│   │   │       ├── rule.repository.ts
│   │   │       ├── webhook-event.repository.ts
│   │   │       ├── delivery-attempt.repository.ts
│   │   │       └── dead-letter.repository.ts
│   │   ├── redis/
│   │   │   ├── client.ts             # ioredis client + BullMQ connection options
│   │   │   ├── idempotency-store.ts  # SET NX EX fast-path dedup
│   │   │   └── rate-limiter.ts       # fixed-window INCR/EXPIRE
│   │   ├── storage/
│   │   │   └── minio-payload-storage.ts  # PayloadStorageRepository (S3-compatible)
│   │   ├── queue/
│   │   │   └── delivery-queue.ts     # BullMQ DeliveryQueue
│   │   └── compute/
│   │       ├── wasm-loader.ts        # loads server-wasm/compute.wasm
│   │       ├── wasm-compute-adapter.ts   # SHA-256/HMAC via WASM (self-testing)
│   │       ├── node-compute-adapter.ts   # reference/fallback (node:crypto)
│   │       └── index.ts              # factory: try WASM, fall back to node
│   │
│   ├── application/                  # ③ USE CASES + SERVICES (orchestration)
│   │   ├── services/
│   │   │   ├── retry-policy.ts       # backoff computation + retryability
│   │   │   ├── config-resolution.ts  # subscription → destination → plan precedence
│   │   │   ├── secret-cipher.ts      # AES-256-GCM for signing secrets at rest
│   │   │   ├── signing.ts            # HMAC verify/sign via ComputeAdapter
│   │   │   ├── rule-evaluator.ts     # JSON-AST filter/validation evaluator
│   │   │   └── payload-manager.ts    # inline vs MinIO threshold decision
│   │   └── use-cases/
│   │       ├── ingest-webhook.ts     # verify → dedupe → store → enqueue
│   │       ├── process-delivery.ts   # filter → rate-limit → sign → send → retry/DLQ
│   │       └── replay-dead-letter.ts # one-click manual replay
│   │
│   └── worker/
│       └── index.ts                  # BullMQ Worker entrypoint (standalone process)
│
├── cpp/                              # C++ → WASM compute
│   ├── compute.cpp                   # (existing) embind browser demo
│   └── compute_raw.cpp               # bare wasm32: SHA-256, HMAC-SHA256, const-time equal
│
├── scripts/
│   └── build-wasm.sh                 # compiles both WASM targets
│
├── db/                               # MySQL migrations + maintenance
│   ├── migrations/
│   │   ├── 001_identity_and_access.sql  (+ .down.sql)
│   │   ├── 002_configuration_and_rules.sql (+ .down.sql)
│   │   └── 003_partitioned_logs.sql    (+ .down.sql)
│   └── maintenance/
│       └── partition_maintenance.sql   # sp_ensure_future_partitions / sp_drop_expired_partitions
│
├── server-wasm/compute.wasm          # built artifact (server target)
├── public/wasm/                      # built artifact (browser target)
├── .env.example                      # environment template (copy to .env)
├── package.json
├── next.config.ts                    # + serverExternalPackages
└── tsconfig.json
```

---

## 2. SOLID layer diagram

```
┌────────────────────────────────────────────────────────────────────┐
│  PRESENTATION  app/api/webhooks/[endpointKey]/route.ts (HTTP)      │
│                src/worker/index.ts (BullMQ)                         │
└───────────────────────────────┬────────────────────────────────────┘
                                │ depends on
┌───────────────────────────────▼────────────────────────────────────┐
│  APPLICATION  use-cases (ingest / process-delivery / replay)        │
│               services (signing, retry, resolution, rules, cipher)  │
└───────┬───────────────────────────────┬────────────────────────────┘
        │ depends on (interfaces only)  │
┌───────▼──────────┐            ┌───────▼────────────────────────────┐
│  DOMAIN (ports)  │            │  INFRASTRUCTURE (adapters)          │
│  - repositories  │◄───────────┤  - MySQL repositories              │
│  - compute       │◄───────────┤  - WASM / node-crypto compute       │
│  - storage       │◄───────────┤  - MinIO payload storage            │
│  - idempotency   │◄───────────┤  - Redis idempotency / rate limit   │
│  - queue         │◄───────────┤  - BullMQ delivery queue            │
└──────────────────┘            └────────────────────────────────────┘
```

Flow: **application** depends on **domain ports** (interfaces); **infrastructure**
adapters implement those ports. `src/bootstrap.ts` is the composition root that
injects concrete adapters into the use cases (constructor injection — no DI framework).

---

## 3. Request / delivery flow

```
Client ──POST /api/webhooks/:key──▶ route.ts
        └─▶ IngestWebhookUseCase
             1. resolve endpoint + tenant
             2. rate limit (Redis)
             3. idempotency (Redis SETNX)
             4. verify signature (WASM HMAC-SHA256)
             5. store payload (inline MySQL | MinIO if > 256 KB)
             6. INSERT webhook_events
             7. enqueue delivery job per subscription (BullMQ)

BullMQ Worker ──▶ ProcessDeliveryUseCase
             1. resolve destination/subscription/plan (precedence)
             2. evaluate filter rule
             3. rate limit (Redis)
             4. load payload, sign outbound request
             5. HTTP POST → destination
             6. record delivery_attempts outcome
             7. on failure: backoff retry (delayed re-enqueue) OR dead_letter_events

Replay ──▶ ReplayDeadLetterUseCase (dashboard)
             marks DLQ replayed + enqueues a new attempt (is_replay=1)
```

---

## 4. Database (MySQL 9.1.0 — `smart_platform`)

| Table | Boundary | Notes |
|---|---|---|
| `plans`, `tenants`, `api_keys` | Identity & Access | FK-enforced, transactional |
| `rules`, `endpoints`, `destinations`, `subscriptions` | Config & Rules | FK-enforced, transactional |
| `webhook_events`, `delivery_attempts`, `dead_letter_events` | Logs | `(id, created_at)` composite PK, monthly `RANGE COLUMNS`, no FKs |

- Config table IDs: `BIGINT UNSIGNED AUTO_INCREMENT`.
- Log table IDs: `BINARY(16)` UUIDv7 (application-generated).
- Raw bodies: `MEDIUMBLOB` (binary-safe); offload threshold 256 KB; 8 KB snippets.
- No `MAXVALUE` partition — run `sp_ensure_future_partitions` ahead of data (else error 1526).

---

## 5. Setup & run commands

```bash
# 1. Install dependencies (adds mysql2, ioredis, bullmq, minio, dotenv, tsx)
npm install

# 2. Create .env and set MASTER_KEY to a long random value
Copy-Item .env.example .env

# 3. Compile C++ → server-wasm/compute.wasm  (requires Emscripten SDK)
npm run build:wasm

# 4. Optional type-check
npm run typecheck

# 5. Start the delivery worker (requires Redis running)
npm run worker            # or: npm run dev:worker  (watch mode)

# 6. Start the Next.js app (API route + dashboard)
npm run dev
```

### Prerequisites
- **MySQL** (WAMP, `smart_platform` DB already migrated) — `127.0.0.1:3306`
- **Redis** — `127.0.0.1:6379`
- **MinIO** — `127.0.0.1:9000` (only touched when payloads exceed 256 KB)
- **Emscripten SDK** — for `npm run build:wasm` (see `README.md` prerequisites)

> The WASM adapter self-tests against Node's `crypto` at startup and transparently
> falls back to `node-crypto` if the module is missing or fails — so the platform
> works even before `npm run build:wasm` succeeds.

### Quick smoke test (after `npm run dev`)

```bash
curl -X POST http://localhost:3000/api/webhooks/<endpoint_key> \
  -H "Content-Type: application/json" \
  -d '{"hello":"world"}'
```
