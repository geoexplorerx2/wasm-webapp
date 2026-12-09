import type { ErrorClass } from '../../domain/entities';
import {
  DEFAULT_QUOTA_LIMITS,
  DEFAULT_RATE_LIMIT,
  DEFAULT_RETRY_POLICY,
  type Price,
  type QuotaLimits,
  type RateLimit,
  type RegionalPrice,
  type RetryPolicy,
} from '../../domain/value-objects';

type AnyRecord = Record<string, unknown>;

function asRecord(value: unknown): AnyRecord | null {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === 'object' ? (parsed as AnyRecord) : null;
    } catch {
      return null;
    }
  }
  return typeof value === 'object' ? (value as AnyRecord) : null;
}

function num(rec: AnyRecord, camel: string, snake: string, fallback: number): number {
  const raw = rec[camel] ?? rec[snake];
  const n = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

/** Normalize MySQL JSON quota_limits (supports both snake_case SQL seeds and camelCase). */
export function mapQuotaLimits(raw: unknown): QuotaLimits {
  const rec = asRecord(raw);
  if (!rec) return { ...DEFAULT_QUOTA_LIMITS };
  return {
    maxEndpoints: num(rec, 'maxEndpoints', 'max_endpoints', DEFAULT_QUOTA_LIMITS.maxEndpoints),
    maxDestinations: num(rec, 'maxDestinations', 'max_destinations', DEFAULT_QUOTA_LIMITS.maxDestinations),
    maxEventsPerMonth: num(rec, 'maxEventsPerMonth', 'max_events_per_month', DEFAULT_QUOTA_LIMITS.maxEventsPerMonth),
    maxPayloadBytes: num(rec, 'maxPayloadBytes', 'max_payload_bytes', DEFAULT_QUOTA_LIMITS.maxPayloadBytes),
    retentionDays: num(rec, 'retentionDays', 'retention_days', DEFAULT_QUOTA_LIMITS.retentionDays),
    rateLimitRps: num(rec, 'rateLimitRps', 'rate_limit_rps', DEFAULT_QUOTA_LIMITS.rateLimitRps),
  };
}

/** Normalize MySQL JSON price (including optional regionalPrices map). */
export function mapPrice(raw: unknown): Price | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const regionalRaw = asRecord(rec.regionalPrices ?? rec.regional_prices);
  let regionalPrices: Record<string, RegionalPrice> | undefined;
  if (regionalRaw) {
    regionalPrices = {};
    for (const [regionKey, val] of Object.entries(regionalRaw)) {
      const r = asRecord(val);
      if (!r) continue;
      regionalPrices[regionKey.toUpperCase()] = {
        currency: String(r.currency ?? rec.currency ?? 'USD'),
        amountCents: num(r, 'amountCents', 'amount_cents', 0),
        billingPeriod: String(r.billingPeriod ?? r.billing_period ?? rec.billingPeriod ?? rec.billing_period ?? 'month'),
      };
    }
  }

  return {
    currency: String(rec.currency ?? 'USD'),
    amountCents: num(rec, 'amountCents', 'amount_cents', 0),
    billingPeriod: String(rec.billingPeriod ?? rec.billing_period ?? 'month'),
    ...(regionalPrices ? { regionalPrices } : {}),
  };
}

/** Normalize MySQL JSON retry_policy. */
export function mapRetryPolicy(raw: unknown): RetryPolicy {
  const rec = asRecord(raw);
  if (!rec) return { ...DEFAULT_RETRY_POLICY, backoff: { ...DEFAULT_RETRY_POLICY.backoff } };

  const b = asRecord(rec.backoff) ?? {};
  const typeRaw = b.type;
  const type = typeRaw === 'fixed' ? 'fixed' : 'exponential';
  const retryOnRaw = rec.retryOn ?? rec.retry_on;

  return {
    maxAttempts: num(rec, 'maxAttempts', 'max_attempts', DEFAULT_RETRY_POLICY.maxAttempts),
    backoff: {
      type,
      baseMs: num(b, 'baseMs', 'base_ms', DEFAULT_RETRY_POLICY.backoff.baseMs),
      factor: num(b, 'factor', 'factor', DEFAULT_RETRY_POLICY.backoff.factor),
      maxMs: num(b, 'maxMs', 'max_ms', DEFAULT_RETRY_POLICY.backoff.maxMs),
      jitter: typeof b.jitter === 'boolean' ? b.jitter : DEFAULT_RETRY_POLICY.backoff.jitter,
    },
    retryOn: Array.isArray(retryOnRaw)
      ? (retryOnRaw.map(String) as ErrorClass[])
      : [...DEFAULT_RETRY_POLICY.retryOn],
  };
}

/** Normalize MySQL JSON rate_limit. */
export function mapRateLimit(raw: unknown): RateLimit | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  return {
    requestsPerSecond: num(rec, 'requestsPerSecond', 'requests_per_second', DEFAULT_RATE_LIMIT.requestsPerSecond),
    burst: num(rec, 'burst', 'burst', DEFAULT_RATE_LIMIT.burst),
  };
}
