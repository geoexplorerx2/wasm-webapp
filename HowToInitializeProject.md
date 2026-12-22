# How to Initialize This Project

Step-by-step guide to set up and run this repository from scratch after cloning from GitHub.

---

## Prerequisites

Install these tools before starting:

- **Git** (on Windows, install Git for Windows so Git Bash is available at `C:\Program Files\Git\bin\bash.exe`)
- **Node.js 20+** and **npm**
- **Docker Desktop** (Windows/macOS) or **Docker Engine + Compose v2** (Linux)
- *(Optional)* **Emscripten SDK (`emsdk`)** — only required if you edit the C++ source files under `cpp/`. A prebuilt `server-wasm/compute.wasm` is already included in the repository. See [HowToInstallEmsdk.md](HowToInstallEmsdk.md).

---

## Step 1: Clone the repository

```bash
git clone <your-github-repo-url>
cd wasm-webapp
```

---

## Step 2: Create and configure `.env`

Copy the example environment file:

```bash
cp .env.example .env
```

Open `.env` and replace the placeholder secrets:

- `MASTER_KEY` — replace with a random string of at least 16 characters (required in production). Generate one with:
  ```bash
  openssl rand -hex 32
  ```
- `DB_PASSWORD` — MySQL root password
- `REDIS_PASSWORD` — Redis password
- `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY` — MinIO credentials

*(Only needed if you plan to enable the optional `dbaas` Docker profile later: `POSTGRES_PASSWORD`, `QDRANT_API_KEY`.)*

---

## Step 3: Install Node.js dependencies

```bash
npm install
```

> **Windows note:** `.npmrc` configures npm scripts to run through Git Bash. If Git Bash is installed somewhere other than `C:\Program Files\Git\bin\bash.exe`, update `.npmrc`.

---

## Step 4: Start Docker infrastructure

Start the core services (`mysql`, `redis`, `minio`, `minio-init`):

```bash
docker compose up -d
```

Wait until the services report `healthy` (and `minio-init` exits with `0`):

```bash
docker compose ps -a
```

> **Optional DBaaS services:** `postgres` (`pgvector`), `pgbouncer`, and `qdrant` are deferred and not required for the webhook platform. Start them only if needed:
> ```bash
> docker compose --profile dbaas up -d
> ```

---

## Step 5: Apply database migrations and partition procedures

Run the idempotent migration script (`001`–`006` + `db/maintenance/partition_maintenance.sql`):

```bash
bash infra/scripts/start-dev.sh --migrate-only
```

Then pre-create future monthly log partitions:

```bash
npm run maintain:partitions
```

---

## Step 6: Verify tests, types, and lint (recommended)

```bash
npm test
npm run typecheck
npm run lint
```

---

## Step 7: Run the application

### Development mode (single command)

Starts Docker core stack, applies migrations, runs the BullMQ worker, and starts the Next.js dev server:

```bash
npm run dev:all
```

### Development mode (two separate terminals)

Terminal 1 — BullMQ delivery worker (also runs startup and daily partition maintenance):

```bash
npm run worker
```

Terminal 2 — Next.js dev server:

```bash
npm run dev
```

### Production mode

Make sure `.env` has a strong non-default `MASTER_KEY` (>= 16 characters), then run:

```bash
npm run build
```

Terminal 1 — Next.js server:

```bash
npm run start
```

Terminal 2 — BullMQ worker:

```bash
npm run worker
```

---

## Step 8: Open the app and smoke-test

1. **Web console:** Open `http://localhost:3000`
2. **Swagger / OpenAPI docs:** Open `http://localhost:3000/api/docs`
3. **Wasm compute check:**
   ```bash
   curl "http://localhost:3000/api/compute?a=2&b=3&scale=10"
   ```
   Expected response:
   ```json
   {"op":"add","a":2,"b":3,"scale":10,"result":50,"backend":"wasm"}
   ```
4. **Seed a demo tenant (development mode only):**
   ```bash
   curl -s -X POST http://localhost:3000/api/dev/seed
   ```
   This returns an `apiKey`, `endpointKey`, `ingestUrl`, and a ready-to-run `sampleCurl` command to send a test webhook end-to-end.

---

## Common Troubleshooting

- **Port already in use (`3306`, `6379`, `9000`, `3000`)**: Update `DB_PORT`, `REDIS_PORT`, or `MINIO_PORT` in `.env`, then restart `docker compose up -d`.
- **`Invalid MASTER_KEY for production`**: Replace the placeholder `MASTER_KEY` in `.env` with a strong secret (`>= 16` chars).
- **MySQL error `1526` (no partition for value)**: Run `npm run maintain:partitions`.
- **MySQL warning on Windows (`World-writable config file '/etc/mysql/conf.d/custom.cnf' is ignored`)**: Harmless Windows bind-mount permission warning; MySQL falls back to default config.
- **Want to rebuild C++/Wasm?**: Follow [HowToInstallEmsdk.md](HowToInstallEmsdk.md) and run `npm run build:wasm`.
- **Reset local Docker data completely**:
  ```bash
  docker compose down -v
  docker compose up -d
  bash infra/scripts/start-dev.sh --migrate-only
  ```
