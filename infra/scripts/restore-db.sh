#!/usr/bin/env bash
set -euo pipefail

# Parameterized restore script from MinIO -> MySQL, PostgreSQL, Redis, or Qdrant.
# Usage: bash infra/scripts/restore-db.sh --target <mysql|postgres|redis|qdrant> --object <key> [--bucket db-backups]

TARGET=""
OBJECT_KEY=""
BACKUP_BUCKET="${MINIO_BACKUP_BUCKET:-db-backups}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET="${2:-}"; shift 2 ;;
    --object) OBJECT_KEY="${2:-}"; shift 2 ;;
    --bucket) BACKUP_BUCKET="${2:-}"; shift 2 ;;
    -h|--help)
      echo "Usage: $0 --target <mysql|postgres|redis|qdrant> --object <s3-key> [--bucket <bucket>]"
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

if [[ -z "$TARGET" || -z "$OBJECT_KEY" ]]; then
  echo "error: --target and --object are required" >&2
  exit 1
fi

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

MINIO_USER="${MINIO_ACCESS_KEY:-minioadmin}"
MINIO_PASS="${MINIO_SECRET_KEY:-minioadmin}"
MINIO_PORT_VAL="${MINIO_PORT:-9000}"

DOWNLOAD_PATH="$TMP_DIR/artifact"
docker run --rm --network host --entrypoint /bin/sh \
  -v "$TMP_DIR:/tmp/out" \
  "${MINIO_MC_IMAGE:-pgsty/mc:latest}" -c \
  "mc alias set local http://127.0.0.1:${MINIO_PORT_VAL} '${MINIO_USER}' '${MINIO_PASS}' >/dev/null && \
   mc cp local/${BACKUP_BUCKET}/${OBJECT_KEY} /tmp/out/artifact"

case "$TARGET" in
  mysql)
    gunzip -c "$DOWNLOAD_PATH" | docker exec -i -e MYSQL_PWD="${DB_PASSWORD:-root}" smart_platform_mysql \
      mysql -u"${DB_USER:-root}" "${DB_NAME:-smart_platform}"
    echo "Restored MySQL from s3://${BACKUP_BUCKET}/${OBJECT_KEY}"
    ;;
  postgres)
    gunzip -c "$DOWNLOAD_PATH" | docker exec -i -e PGPASSWORD="${POSTGRES_PASSWORD:-change-me-postgres-password}" smart_platform_postgres \
      pg_restore -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-smart_platform_vec}" --clean --if-exists
    echo "Restored PostgreSQL from s3://${BACKUP_BUCKET}/${OBJECT_KEY}"
    ;;
  redis)
    gunzip -c "$DOWNLOAD_PATH" > "$TMP_DIR/dump.rdb"
    docker compose stop redis
    docker cp "$TMP_DIR/dump.rdb" smart_platform_redis:/data/dump.rdb
    docker compose start redis
    echo "Restored Redis RDB from s3://${BACKUP_BUCKET}/${OBJECT_KEY}"
    ;;
  qdrant)
    curl -fsS -X POST "http://127.0.0.1:${QDRANT_PORT:-6333}/snapshots/recover" \
      -H "api-key: ${QDRANT_API_KEY:-change-me-qdrant-key}" \
      -F "snapshot=@${DOWNLOAD_PATH}"
    echo "Restored Qdrant snapshot from s3://${BACKUP_BUCKET}/${OBJECT_KEY}"
    ;;
  *)
    echo "Invalid --target: $TARGET" >&2
    exit 1
    ;;
esac
