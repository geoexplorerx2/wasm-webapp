import 'dotenv/config';

function str(name: string, def: string): string {
  const v = process.env[name];
  return v === undefined || v === '' ? def : v;
}

function int(name: string, def: number): number {
  const v = process.env[name];
  if (v === undefined || v === '') return def;
  const n = Number(v);
  return Number.isFinite(n) ? n : def;
}

function bool(name: string, def: boolean): boolean {
  const v = process.env[name];
  if (v === undefined || v === '') return def;
  return v === 'true' || v === '1';
}

export const config = {
  env: str('NODE_ENV', 'development'),

  db: {
    host: str('DB_HOST', '127.0.0.1'),
    port: int('DB_PORT', 3306),
    user: str('DB_USER', 'root'),
    password: str('DB_PASSWORD', 'root'),
    database: str('DB_NAME', 'smart_platform'),
    connectionLimit: int('DB_CONNECTION_LIMIT', 10),
  },

  redis: {
    host: str('REDIS_HOST', '127.0.0.1'),
    port: int('REDIS_PORT', 6379),
    password: str('REDIS_PASSWORD', ''),
  },

  minio: {
    endPoint: str('MINIO_ENDPOINT', '127.0.0.1'),
    port: int('MINIO_PORT', 9000),
    useSSL: bool('MINIO_USE_SSL', false),
    accessKey: str('MINIO_ACCESS_KEY', 'minioadmin'),
    secretKey: str('MINIO_SECRET_KEY', 'minioadmin'),
    bucket: str('MINIO_BUCKET', 'webhook-payloads'),
  },

  payload: {
    inlineThresholdBytes: int('PAYLOAD_INLINE_THRESHOLD_BYTES', 256 * 1024),
    snippetBytes: int('PAYLOAD_SNIPPET_BYTES', 8 * 1024),
  },

  queue: {
    deliveryQueueName: str('DELIVERY_QUEUE_NAME', 'delivery'),
    workerConcurrency: int('WORKER_CONCURRENCY', 10),
  },

  idempotency: {
    ttlSeconds: int('IDEMPOTENCY_TTL_SECONDS', 86400),
  },

  security: {
    masterKey: str('MASTER_KEY', 'change-me-to-a-long-random-secret'),
    secretKeyId: str('SECRET_KEY_ID', 'local-master-key'),
  },

  wasm: {
    enabled: bool('WASM_ENABLED', true),
    path: str('WASM_COMPUTE_PATH', 'server-wasm/compute.wasm'),
  },
};

export const PLACEHOLDER_MASTER_KEY = 'change-me-to-a-long-random-secret';

/** Fail fast in production when MASTER_KEY is missing, weak, or left at the placeholder default. */
export function assertSecurityConfig(cfg: AppConfig = config): void {
  if (cfg.env !== 'production') return;
  const key = cfg.security.masterKey?.trim() ?? '';
  if (!key || key === PLACEHOLDER_MASTER_KEY || key.length < 16) {
    throw new Error(
      'Invalid MASTER_KEY for production: set an explicit non-default secret (>= 16 chars)',
    );
  }
}

export type AppConfig = typeof config;
