#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# smart_platform — Idempotent Infra, Migrations & App Startup Script
# Usage:
#   bash infra/scripts/start-dev.sh              # infra + migrations + worker + next dev
#   bash infra/scripts/start-dev.sh --migrate-only
# =============================================================================

MIGRATE_ONLY=false
if [[ "${1:-}" == "--migrate-only" ]]; then
  MIGRATE_ONLY=true
fi

if [[ ! -f .env ]]; then
  echo "error: .env not found. Copy .env.example to .env first." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source .env
set +a

echo "[1/4] Starting Docker Compose infrastructure..."
docker compose up -d

echo "[2/4] Waiting for MySQL healthcheck..."
for i in $(seq 1 30); do
  mysql_ok="$(docker inspect -f '{{.State.Health.Status}}' smart_platform_mysql 2>/dev/null || echo starting)"
  if [[ "$mysql_ok" == "healthy" ]]; then
    break
  fi
  if [[ "$i" -eq 30 ]]; then
    echo "error: timed out waiting for MySQL ($mysql_ok)" >&2
    exit 1
  fi
  sleep 2
done

MYSQL_PWD_VAL="${DB_PASSWORD:-root}"
MYSQL_USER_VAL="${DB_USER:-root}"
MYSQL_DB_VAL="${DB_NAME:-smart_platform}"

mysql_exec() {
  docker exec -i -e MYSQL_PWD="$MYSQL_PWD_VAL" smart_platform_mysql \
    mysql -u"$MYSQL_USER_VAL" "$MYSQL_DB_VAL" "$@"
}

has_table() {
  local tbl="$1"
  local found
  found="$(mysql_exec -Nse "SHOW TABLES LIKE '${tbl}';")"
  [[ "$found" == "$tbl" ]]
}

echo "[3/4] Running idempotent MySQL migrations & PostgreSQL pgvector..."
if ! has_table "plans"; then
  echo "  -> applying 001_identity_and_access.sql"
  mysql_exec < db/migrations/001_identity_and_access.sql
else
  echo "  -> skipping 001_identity_and_access.sql (already applied)"
fi

if ! has_table "rules"; then
  echo "  -> applying 002_configuration_and_rules.sql"
  mysql_exec < db/migrations/002_configuration_and_rules.sql
else
  echo "  -> skipping 002_configuration_and_rules.sql (already applied)"
fi

if ! has_table "webhook_events"; then
  echo "  -> applying 003_partitioned_logs.sql"
  mysql_exec < db/migrations/003_partitioned_logs.sql
else
  echo "  -> skipping 003_partitioned_logs.sql (already applied)"
fi

if ! has_table "users"; then
  echo "  -> applying 004_users_and_paid_plans.sql"
  mysql_exec < db/migrations/004_users_and_paid_plans.sql
else
  echo "  -> skipping 004_users_and_paid_plans.sql (already applied)"
fi

echo "  -> applying 005_reconcile_enterprise_plan.sql"
mysql_exec < db/migrations/005_reconcile_enterprise_plan.sql

if ! mysql_exec -Nse "SHOW COLUMNS FROM destinations LIKE 'transform_rule_id';" | grep -q transform_rule_id; then
  echo "  -> applying 006_transform_rule_columns.sql"
  mysql_exec < db/migrations/006_transform_rule_columns.sql
else
  echo "  -> skipping 006_transform_rule_columns.sql (already applied)"
fi

echo "  -> applying db/maintenance/partition_maintenance.sql"
mysql_exec < db/maintenance/partition_maintenance.sql

if [[ "$(docker inspect -f '{{.State.Running}}' smart_platform_postgres 2>/dev/null || echo false)" == "true" ]]; then
  echo "  -> ensuring pgvector extension in PostgreSQL (dbaas profile active)"
  docker exec -i -e PGPASSWORD="${POSTGRES_PASSWORD:-change-me-postgres-password}" smart_platform_postgres \
    psql -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-smart_platform_vec}" \
    -c "CREATE EXTENSION IF NOT EXISTS vector;" >/dev/null
else
  echo "  -> skipping PostgreSQL pgvector (deferred dbaas profile not running)"
fi

if [[ "$MIGRATE_ONLY" == "true" ]]; then
  echo "Migrations complete (--migrate-only)."
  exit 0
fi

echo "[4/4] Starting BullMQ worker and Next.js dev server..."
WORKER_PID=""
cleanup() {
  if [[ -n "$WORKER_PID" ]] && kill -0 "$WORKER_PID" 2>/dev/null; then
    echo "Stopping worker (PID $WORKER_PID)..."
    kill "$WORKER_PID" 2>/dev/null || true
    wait "$WORKER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

npm run worker &
WORKER_PID=$!

npm run dev
