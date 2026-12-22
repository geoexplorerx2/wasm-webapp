import type { Plan, Tenant } from '../../domain/entities';
import type {
  DestinationRepository,
  EndpointRepository,
  TenantSubscriptionRepository,
  WebhookEventRepository,
} from '../../domain/ports/repositories';
import { DEFAULT_QUOTA_LIMITS, type QuotaLimits } from '../../domain/value-objects';
import { toMySqlUtc6 } from '../../lib/datetime';
import { ForbiddenError, RateLimitedError } from '../../lib/errors';

/** Resolves and enforces tenant/plan quota limits. */
export class QuotaService {
  constructor(
    private readonly endpoints: EndpointRepository,
    private readonly destinations: DestinationRepository,
    private readonly events: WebhookEventRepository,
    private readonly tenantSubscriptions?: TenantSubscriptionRepository,
  ) {}

  resolveEffectiveQuotas(tenant: Tenant, plan: Plan | null): QuotaLimits {
    return tenant.quotaLimits ?? plan?.quotaLimits ?? DEFAULT_QUOTA_LIMITS;
  }

  /**
   * Resolves the active billing usage window from `tenant_subscriptions`,
   * falling back to the current UTC calendar month when no subscription exists.
   */
  async resolveUsageWindow(
    tenantId: number,
    now = new Date(),
  ): Promise<{ startUtc6: string; endUtc6: string }> {
    if (this.tenantSubscriptions) {
      const sub = await this.tenantSubscriptions.findByTenantId(tenantId);
      if (sub?.currentPeriodStart) {
        const endUtc6 =
          sub.currentPeriodEnd ??
          toMySqlUtc6(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000));
        return { startUtc6: sub.currentPeriodStart, endUtc6 };
      }
    }
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
    return {
      startUtc6: toMySqlUtc6(monthStart),
      endUtc6: toMySqlUtc6(nextMonthStart),
    };
  }

  async assertWithinMonthlyEventQuota(tenant: Tenant, plan: Plan | null, now = new Date()): Promise<QuotaLimits> {
    const quota = this.resolveEffectiveQuotas(tenant, plan);
    if (quota.maxEventsPerMonth > 0) {
      const window = await this.resolveUsageWindow(tenant.id, now);
      const count = await this.events.countByTenantInRange(
        tenant.id,
        window.startUtc6,
        window.endUtc6,
      );
      if (count >= quota.maxEventsPerMonth) {
        throw new RateLimitedError('Monthly event quota exceeded');
      }
    }
    return quota;
  }

  async assertCanCreateEndpoint(tenant: Tenant, plan: Plan | null): Promise<void> {
    const quota = this.resolveEffectiveQuotas(tenant, plan);
    const count = await this.endpoints.countActiveByTenant(tenant.id);
    if (count >= quota.maxEndpoints) {
      throw new ForbiddenError('Tenant endpoint quota exceeded');
    }
  }

  async assertCanCreateDestination(tenant: Tenant, plan: Plan | null): Promise<void> {
    const quota = this.resolveEffectiveQuotas(tenant, plan);
    const count = await this.destinations.countActiveByTenant(tenant.id);
    if (count >= quota.maxDestinations) {
      throw new ForbiddenError('Tenant destination quota exceeded');
    }
  }
}
