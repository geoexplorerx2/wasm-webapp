import type { Destination, Plan, Subscription } from '../../domain/entities';
import type { RateLimit, RetryPolicy } from '../../domain/value-objects';
import { DEFAULT_RATE_LIMIT, DEFAULT_RETRY_POLICY } from '../../domain/value-objects';

/**
 * Resolves the effective configuration for a delivery, implementing the
 * precedence chain:
 *   subscription override  ->  destination default  ->  plan ceiling
 * (see the schema design notes in db/migrations/002).
 */
export class ConfigResolution {
  resolveRetryPolicy(destination: Destination, subscription: Subscription | null): RetryPolicy {
    return subscription?.retryPolicy ?? destination.retryPolicy ?? DEFAULT_RETRY_POLICY;
  }

  resolveRateLimit(destination: Destination, subscription: Subscription | null, plan: Plan | null): RateLimit {
    const chosen = subscription?.rateLimit ?? destination.rateLimit ?? DEFAULT_RATE_LIMIT;
    const ceiling = plan?.quotaLimits.rateLimitRps ?? Number.POSITIVE_INFINITY;
    return { requestsPerSecond: Math.min(chosen.requestsPerSecond, ceiling), burst: chosen.burst };
  }

  resolveFilterRuleId(destination: Destination, subscription: Subscription | null): number | null {
    return subscription?.filterRuleId ?? destination.filterRuleId ?? null;
  }

  resolveValidationRuleId(destination: Destination, subscription: Subscription | null): number | null {
    return subscription?.validationRuleId ?? destination.validationRuleId ?? null;
  }

  resolveTransformRuleId(destination: Destination, subscription?: Subscription | null): number | null {
    if (subscription?.transformRuleId) return subscription.transformRuleId;
    if (destination.transformRuleId) return destination.transformRuleId;
    // Legacy fallback for rows still using destination.metadata.transformRuleId.
    const meta = destination.metadata;
    if (!meta || typeof meta !== 'object') return null;
    const raw = (meta as Record<string, unknown>).transformRuleId;
    return typeof raw === 'number' && Number.isInteger(raw) && raw > 0 ? raw : null;
  }
}
