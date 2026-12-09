import type { Plan, Tenant } from '../../domain/entities';
import type {
  DestinationRepository,
  EndpointRepository,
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
  ) {}

  resolveEffectiveQuotas(tenant: Tenant, plan: Plan | null): QuotaLimits {
    return tenant.quotaLimits ?? plan?.quotaLimits ?? DEFAULT_QUOTA_LIMITS;
  }

  async assertWithinMonthlyEventQuota(tenant: Tenant, plan: Plan | null, now = new Date()): Promise<QuotaLimits> {
    const quota = this.resolveEffectiveQuotas(tenant, plan);
    if (quota.maxEventsPerMonth > 0) {
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
      const nextMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 0, 0, 0, 0));
      const count = await this.events.countByTenantInRange(
        tenant.id,
        toMySqlUtc6(monthStart),
        toMySqlUtc6(nextMonthStart),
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
