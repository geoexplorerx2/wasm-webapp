# smart_platform — Webhook Management Platform

Multi-tenant webhook ingestion, routing, C++/Wasm rule evaluation, async BullMQ delivery with retries & DLQ replay, dual auth (API keys + session cookies), regional billing/quotas, and localization (`en_US`, `fa_IR` RTL, `tr_TR`).

## Architecture

- **Next.js 16 App Router** (`app/`): Management console UI + REST API routes + Swagger UI (`/api/docs`, `/api/openapi.json`).
- **BullMQ Worker** (`src/worker/index.ts`): Consumes delivery jobs, evaluates filter/validation/transform rules, enforces SSRF-safe pinned delivery with manual redirect checks, handles retries/backoff, dead-letters failures, and runs daily partition maintenance.
- **C++/Wasm Compute** (`cpp/compute_raw.cpp` -> `server-wasm/compute.wasm`): Bare `wasm32` module (SHA-256, HMAC-SHA256, constant-time verify, JSON validation, rule AST evaluation, payload transforms) with automatic self-test and `NodeCryptoComputeAdapter` fallback.
- **MySQL 8.0** (`db/migrations/001`–`006`): Relational identity/config tables + monthly `RANGE COLUMNS (created_at)` partitioned append-only logs (`webhook_events`, `delivery_attempts`, `dead_letter_events`).
- **Redis 7**: BullMQ delivery queue, fixed-window rate limiting, and fast-path idempotency (`SET NX EX` with Lua compare-and-delete release + MySQL durable fallback).
- **MinIO**: S3-compatible object storage for payloads exceeding `PAYLOAD_INLINE_THRESHOLD_BYTES` (default 256 KB) and DB backups.

> **Deferred DBaaS services:** `postgres` (`pgvector`), `pgbouncer`, and `qdrant` are scoped under Docker Compose profile `dbaas` (`docker compose --profile dbaas up -d`) and are not yet wired to the application control plane.

## Quickstart

1. Copy environment config:
   ```bash
   cp .env.example .env
   ```
   In production (`NODE_ENV=production`), set a strong non-default `MASTER_KEY` (>= 16 chars). Simulated billing is disabled in production unless `ALLOW_SIMULATED_BILLING=true`.

2. Start core infrastructure, run migrations (`001`–`006` + `partition_maintenance.sql`), start worker, and launch Next.js dev server:
   ```bash
   npm run dev:all
   ```
   Or apply migrations only:
   ```bash
   bash infra/scripts/start-dev.sh --migrate-only
   ```

3. Build the server Wasm module (optional — prebuilt `server-wasm/compute.wasm` is committed; requires `emsdk`):
   ```bash
   npm run build:wasm
   ```
   The legacy Emscripten browser demo (`cpp/compute.cpp` -> `public/wasm/compute.{js,wasm}`) is unused by the console and opt-in via `bash scripts/build-wasm.sh --with-browser-demo`.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Production Next.js build |
| `npm run start` | Serve production Next.js build |
| `npm run worker` | Run BullMQ delivery worker + daily partition maintenance |
| `npm run dev:worker` | Run delivery worker with watch mode |
| `npm run maintain:partitions` | Manually run `sp_ensure_future_partitions` (supports `--months-ahead`, `--drop-expired`, `--retain-months`) |
| `npm run dev:all` | Start Docker core stack, apply migrations, start worker & Next.js |
| `npm run build:wasm` | Compile bare `wasm32` server compute module (`server-wasm/compute.wasm`) |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run ESLint |

## Key API Endpoints

- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Ingestion**: `POST /api/webhooks/:endpointKey`
- **Resources**: `/api/endpoints`, `/api/destinations`, `/api/rules`, `/api/subscriptions` (full CRUD)
- **Logs & DLQ**: `GET /api/events`, `GET /api/delivery-attempts`, `GET /api/dead-letters`, `POST /api/dead-letters/:id/replay`, `POST /api/dead-letters/:id/discard`
- **Plans & i18n**: `GET /api/plans`, `GET/PATCH /api/tenant/plan`, `GET/PATCH /api/tenant/localization`
- **Diagnostics & Docs**: `GET /api/compute`, `GET /api/docs`, `GET /api/openapi.json`
- **Dev only (404 in prod)**: `GET/POST /api/dev/seed`, `GET/POST /api/dev/echo`
