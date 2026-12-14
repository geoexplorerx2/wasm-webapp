#!/usr/bin/env bash
set -euo pipefail

# Generate a local development CA and multi-SAN server certificate for
# smart_platform services (MySQL, Postgres, PgBouncer, Redis, Qdrant, MinIO).
# Output: infra/certs/{ca.crt,ca.key,server.crt,server.key}

CERT_DIR="${1:-infra/certs}"
DAYS="${CERT_DAYS:-365}"

if ! command -v openssl >/dev/null 2>&1; then
  echo "error: openssl is required" >&2
  exit 1
fi

mkdir -p "$CERT_DIR"

cat > "$CERT_DIR/san.cnf" <<'EOF'
[req]
default_bits = 2048
prompt = no
default_md = sha256
req_extensions = v3_req
distinguished_name = dn

[dn]
C = US
O = smart_platform
CN = smart-platform-local

[v3_req]
subjectAltName = @alt_names
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth, clientAuth

[alt_names]
DNS.1 = localhost
DNS.2 = mysql
DNS.3 = postgres
DNS.4 = pgbouncer
DNS.5 = redis
DNS.6 = qdrant
DNS.7 = minio
IP.1 = 127.0.0.1
IP.2 = ::1
EOF

if [[ ! -f "$CERT_DIR/ca.key" || ! -f "$CERT_DIR/ca.crt" ]]; then
  openssl genrsa -out "$CERT_DIR/ca.key" 4096
  openssl req -x509 -new -nodes -key "$CERT_DIR/ca.key" -sha256 -days "$DAYS" \
    -subj "/C=US/O=smart_platform/CN=smart-platform-dev-ca" \
    -out "$CERT_DIR/ca.crt"
fi

openssl genrsa -out "$CERT_DIR/server.key" 2048
openssl req -new -key "$CERT_DIR/server.key" -out "$CERT_DIR/server.csr" -config "$CERT_DIR/san.cnf"
openssl x509 -req -in "$CERT_DIR/server.csr" -CA "$CERT_DIR/ca.crt" -CAkey "$CERT_DIR/ca.key" \
  -CAcreateserial -out "$CERT_DIR/server.crt" -days "$DAYS" -sha256 \
  -extensions v3_req -extfile "$CERT_DIR/san.cnf"

rm -f "$CERT_DIR/server.csr" "$CERT_DIR/san.cnf" "$CERT_DIR/ca.srl"
chmod 600 "$CERT_DIR/ca.key" "$CERT_DIR/server.key"

echo "Generated dev TLS certificates in $CERT_DIR"
