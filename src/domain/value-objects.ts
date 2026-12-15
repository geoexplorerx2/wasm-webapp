import type { ErrorClass } from './entities';

export type RetryBackoff = {
  type: 'exponential' | 'fixed';
  baseMs: number;
  factor: number;
  maxMs: number;
  jitter: boolean;
};

export type RetryPolicy = {
  maxAttempts: number;
  backoff: RetryBackoff;
  retryOn: ErrorClass[];
};

export type RateLimit = {
  requestsPerSecond: number;
  burst: number;
};

export type QuotaLimits = {
  maxEndpoints: number;
  maxDestinations: number;
  maxEventsPerMonth: number;
  maxPayloadBytes: number;
  retentionDays: number;
  rateLimitRps: number;
};

export type DbEngine = 'mysql' | 'postgres' | 'redis' | 'qdrant';

export type DbaasLimits = {
  maxDbInstances: number;
  maxDbStorageGb: number;
  maxDbMemoryMb: number;
  allowedDbEngines: DbEngine[];
  backupRetentionDays: number;
};

export type RegionalPrice = {
  currency: string;
  amountCents: number;
  billingPeriod: string;
};

export type Price = RegionalPrice & {
  regionalPrices?: Record<string, RegionalPrice>;
};

export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 5,
  backoff: { type: 'exponential', baseMs: 1000, factor: 2, maxMs: 60_000, jitter: true },
  retryOn: ['network', 'timeout', 'tls', 'dns', 'http_5xx', 'rate_limited', 'internal'],
};

export const DEFAULT_RATE_LIMIT: RateLimit = {
  requestsPerSecond: 10,
  burst: 10,
};

export const DEFAULT_QUOTA_LIMITS: QuotaLimits = {
  maxEndpoints: 5,
  maxDestinations: 5,
  maxEventsPerMonth: 10_000,
  maxPayloadBytes: 262_144,
  retentionDays: 90,
  rateLimitRps: 10,
};

export const DEFAULT_DBAAS_LIMITS: DbaasLimits = {
  maxDbInstances: 1,
  maxDbStorageGb: 2,
  maxDbMemoryMb: 256,
  allowedDbEngines: ['postgres', 'redis'],
  backupRetentionDays: 0,
};
