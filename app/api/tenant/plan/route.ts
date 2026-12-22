import {
  formatTimestamp,
  localizeStatus,
  resolveRequestLocalization,
} from '../../../../src/application/services/localization';
import { nowUtc6, toMySqlUtc6 } from '../../../../src/lib/datetime';
import { DEFAULT_DBAAS_LIMITS } from '../../../../src/domain/value-objects';
import { ConflictError, NotFoundError, ValidationError } from '../../../../src/lib/errors';
import { authenticateRequest, handleApiError, parseJsonBody } from '../../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'plans:read');
    locale = loc.locale;

    const tenant = await app.repos.tenants.findById(auth.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');

    const plan = tenant.planId ? await app.repos.plans.findById(tenant.planId) : null;
    const regionParam = new URL(request.url).searchParams.get('region');
    const usageWindow = await app.services.quota.resolveUsageWindow(tenant.id);

    const [endpointsCount, destinationsCount, monthlyEventsCount, subscription] = await Promise.all([
      app.repos.endpoints.countActiveByTenant(tenant.id),
      app.repos.destinations.countActiveByTenant(tenant.id),
      app.repos.events.countByTenantInRange(tenant.id, usageWindow.startUtc6, usageWindow.endUtc6),
      app.repos.tenantSubscriptions.findByTenantId(tenant.id),
    ]);

    return Response.json({
      tenantId: tenant.id,
      locale: loc.locale,
      timezone: loc.timezone,
      status: tenant.status,
      statusLabel: localizeStatus(tenant.status, loc.locale),
      createdAt: tenant.createdAt,
      createdAtLocal: formatTimestamp(tenant.createdAt, loc.locale, loc.timezone),
      plan: plan
        ? {
            id: plan.id,
            code: plan.code,
            name: plan.name,
            description: plan.description,
            price: app.services.pricing.resolvePlanPrice(plan, tenant, regionParam, loc.locale),
            quotaLimits: plan.quotaLimits,
            dbaasLimits: plan.dbaasLimits,
          }
        : null,
      subscription: subscription
        ? {
            billingStatus: subscription.billingStatus,
            billingStatusLabel: localizeStatus(subscription.billingStatus, loc.locale),
            billingProviderRef: subscription.billingProviderRef,
            currentPeriodStart: subscription.currentPeriodStart,
            currentPeriodEnd: subscription.currentPeriodEnd,
          }
        : null,
      effectiveQuotaLimits: app.services.quota.resolveEffectiveQuotas(tenant, plan),
      effectiveDbaasLimits: plan?.dbaasLimits ?? DEFAULT_DBAAS_LIMITS,
      usage: {
        endpoints: endpointsCount,
        destinations: destinationsCount,
        monthlyEvents: monthlyEventsCount,
      },
    });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'plans:write');
    locale = loc.locale;

    const body = await parseJsonBody(request);
    const planCode = typeof body.planCode === 'string' ? body.planCode.trim() : undefined;
    const planId = typeof body.planId === 'number' && Number.isInteger(body.planId) ? body.planId : undefined;
    if (!planCode && !planId) {
      throw new ValidationError('planCode or planId is required');
    }

    const targetPlan = planCode
      ? await app.repos.plans.findByCode(planCode)
      : await app.repos.plans.findById(planId as number);
    if (!targetPlan || !targetPlan.isActive) {
      throw new NotFoundError('Active plan not found');
    }

    const tenant = await app.repos.tenants.findById(auth.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');

    const effective = app.services.quota.resolveEffectiveQuotas(tenant, targetPlan);
    const [endpointsCount, destinationsCount] = await Promise.all([
      app.repos.endpoints.countActiveByTenant(tenant.id),
      app.repos.destinations.countActiveByTenant(tenant.id),
    ]);

    if (endpointsCount > effective.maxEndpoints) {
      throw new ConflictError(
        `Current endpoint count (${endpointsCount}) exceeds target plan limit (${effective.maxEndpoints})`,
      );
    }
    if (destinationsCount > effective.maxDestinations) {
      throw new ConflictError(
        `Current destination count (${destinationsCount}) exceeds target plan limit (${effective.maxDestinations})`,
      );
    }

    const regionParam = typeof body.region === 'string' ? body.region : undefined;
    const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod : undefined;
    const resolvedPrice = app.services.pricing.resolvePlanPrice(targetPlan, tenant, regionParam, loc.locale);

    const checkout = await app.services.billing.checkout({
      tenantId: tenant.id,
      planCode: targetPlan.code,
      region: resolvedPrice?.region ?? 'US',
      currency: resolvedPrice?.currency ?? 'USD',
      amountCents: resolvedPrice?.amountCents ?? 0,
      paymentMethod,
    });

    const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const subscription = await app.repos.tenantSubscriptions.upsert({
      tenantId: tenant.id,
      planId: targetPlan.id,
      billingStatus: checkout.billingStatus,
      billingProviderRef: checkout.providerRef,
      currentPeriodStart: nowUtc6(),
      currentPeriodEnd: toMySqlUtc6(periodEnd),
    });

    const shouldActivatePlan =
      checkout.billingStatus === 'active' || checkout.billingStatus === 'trialing';
    const effectiveTenant = shouldActivatePlan
      ? await app.repos.tenants.updatePlan(tenant.id, targetPlan.id)
      : tenant;
    if (!effectiveTenant) throw new NotFoundError('Tenant not found');
    const activePlan = shouldActivatePlan
      ? targetPlan
      : effectiveTenant.planId
        ? await app.repos.plans.findById(effectiveTenant.planId)
        : null;

    return Response.json({
      tenantId: effectiveTenant.id,
      locale: effectiveTenant.locale,
      timezone: effectiveTenant.timezone,
      pendingPlanChange: !shouldActivatePlan,
      plan: activePlan
        ? {
            id: activePlan.id,
            code: activePlan.code,
            name: activePlan.name,
            price: app.services.pricing.resolvePlanPrice(activePlan, effectiveTenant, regionParam, loc.locale),
            quotaLimits: activePlan.quotaLimits,
            dbaasLimits: activePlan.dbaasLimits,
          }
        : null,
      subscription: {
        billingStatus: subscription.billingStatus,
        billingStatusLabel: localizeStatus(subscription.billingStatus, loc.locale),
        billingProviderRef: subscription.billingProviderRef,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
      },
      checkout,
      effectiveQuotaLimits: app.services.quota.resolveEffectiveQuotas(effectiveTenant, activePlan),
      effectiveDbaasLimits: activePlan?.dbaasLimits ?? DEFAULT_DBAAS_LIMITS,
    });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
