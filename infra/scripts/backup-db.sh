#!/usr/bin/env bash
set -euo pipefail

# Parameterized backup script for MySQL, Redis, and deferred DBaaS services
# (PostgreSQL, Qdrant — active only under `docker compose --profile dbaas`) -> MinIO.
# Usage: bash infra/scripts/backup-db.sh --target <mysql|postgres|redis|qdrant|all> [--bucket db-backups]

TARGET="all"
BACKUP_BUCKET="${MINIO_BACKUP_BUCKET:-db-backups}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET="${2:-}"; shift 2 ;;
    --bucket) BACKUP_BUCKET="${2:-}"; shift 2 ;;
    -h|--help)
      echo "Usage: $0 --target <mysql|postgres|redis|qdrant|all> [--bucket <bucket>]"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

MINIO_USER="${MINIO_ACCESS_KEY:-minioadmin}"
MINIO_PASS="${MINIO_SECRET_KEY:-minioadmin}"
MINIO_PORT_VAL="${MINIO_PORT:-9000}"

upload_to_minio() {
  local local_file="$1"
  local remote_key="$2"
  docker run --rm --network host --entrypoint /bin/sh \
    -v "$local_file:/tmp/upload.bin:ro" \
    "${MINIO_MC_IMAGE:-pgsty/mc:latest}" -c \
    "mc alias set local http://127.0.0.1:${MINIO_PORT_VAL} '${MINIO_USER}' '${MINIO_PASS}' >/dev/null && \
     mc mb --ignore-existing local/${BACKUP_BUCKET} >/dev/null && \
     mc cp /tmp/upload.bin local/${BACKUP_BUCKET}/${remote_key}"
  echo "Uploaded s3://${BACKUP_BUCKET}/${remote_key}"
}

backup_mysql() {
  local out="$TMP_DIR/mysql_${STAMP}.sql.gz"
  docker exec -e MYSQL_PWD="${DB_PASSWORD:-root}" smart_platform_mysql \
    mysqldump -u"${DB_USER:-root}" --single-transaction --routines --triggers "${DB_NAME:-smart_platform}" \
    | gzip -c > "$out"
  upload_to_minio "$out" "mysql/${STAMP}.sql.gz"
}

backup_postgres() {
  local out="$TMP_DIR/postgres_${STAMP}.dump.gz"
  docker exec -e PGPASSWORD="${POSTGRES_PASSWORD:-change-me-postgres-password}" smart_platform_postgres \
    pg_dump -U "${POSTGRES_USER:-postgres}" -Fc "${POSTGRES_DB:-smart_platform_vec}" \
    | gzip -c > "$out"
  upload_to_minio "$out" "postgres/${STAMP}.dump.gz"
}

backup_redis() {
  local out="$TMP_DIR/redis_${STAMP}.rdb.gz"
  docker exec -e REDISCLI_AUTH="${REDIS_PASSWORD:-change-me-redis-password}" smart_platform_redis redis-cli BGSAVE >/dev/null
  sleep 2
  docker cp smart_platform_redis:/data/dump.rdb "$TMP_DIR/dump.rdb"
  gzip -c "$TMP_DIR/dump.rdb" > "$out"
  upload_to_minio "$out" "redis/${STAMP}.rdb.gz"
}

backup_qdrant() {
  local out="$TMP_DIR/qdrant_${STAMP}.snapshot"
  local snap_json
  snap_json="$(curl -fsS -X POST "http://127.0.0.1:${QDRANT_PORT:-6333}/snapshots" \
    -H "api-key: ${QDRANT_API_KEY:-change-me-qdrant-key}")"
  local snap_name
  snap_name="$(echo "$snap_json" | sed -n 's/.*"name":"\([^"]*\)".*/\1/p')"
  if [[ -z "$snap_name" ]]; then
    echo "error: failed to create Qdrant full snapshot: $snap_json" >&2
    exit 1
  fi
  curl -fsS "http://127.0.0.1:${QDRANT_PORT:-6333}/snapshots/${snap_name}" \
    -H "api-key: ${QDRANT_API_KEY:-change-me-qdrant-key}" -o "$out"
  upload_to_minio "$out" "qdrant/${STAMP}_${snap_name}"
}

case "$TARGET" in
  mysql) backup_mysql ;;
  postgres) backup_postgres ;;
  redis) backup_redis ;;
  qdrant) backup_qdrant ;;
  all)
    backup_mysql
    backup_postgres
    backup_redis
    backup_qdrant
    ;;
  *) echo "Invalid --target: $TARGET" >&2; exit 1 ;;
esac
