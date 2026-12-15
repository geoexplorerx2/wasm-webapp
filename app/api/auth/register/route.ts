import { randomBytes } from 'node:crypto';
import { resolveSupportedLocale, normalizeTimezone } from '../../../../i18n';
import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import { buildSessionCookie, hashPassword } from '../../../../src/application/services/session-auth';
import { getApp } from '../../../../src/bootstrap';
import { nowUtc6, toMySqlUtc6 } from '../../../../src/lib/datetime';
import { ConflictError, NotFoundError, ValidationError } from '../../../../src/lib/errors';
import { ulid } from '../../../../src/lib/uuid';
import { handleApiError, parseJsonBody } from '../../../../src/presentation/api-helpers';

export async function POST(request: Request): Promise<Response> {
  const reqLoc = resolveRequestLocalization(request);
  try {
    const app = await getApp();
    const body = await parseJsonBody(request);

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
    const tenantName =
      typeof body.tenantName === 'string' && body.tenantName.trim()
        ? body.tenantName.trim()
        : `${fullName || 'Tenant'} Workspace`;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError('Valid email is required');
    }
    if (password.length < 8) {
      throw new ValidationError('Password must be at least 8 characters');
    }
    if (!fullName) {
      throw new ValidationError('fullName is required');
    }

    const existing = await app.repos.users.findByEmail(email);
    if (existing) {
      throw new ConflictError('Email is already registered');
    }

    const planCode = typeof body.planCode === 'string' && body.planCode.trim() ? body.planCode.trim() : 'free';
    const plan = await app.repos.plans.findByCode(planCode);
    if (!plan || !plan.isActive) {
      throw new NotFoundError('Selected plan not found');
    }

    const locale = resolveSupportedLocale(typeof body.locale === 'string' ? body.locale : reqLoc.locale);
    const timezone = normalizeTimezone(typeof body.timezone === 'string' ? body.timezone : reqLoc.timezone);
    const region = typeof body.region === 'string' && body.region.trim() ? body.region.trim().toUpperCase() : 'US';

    const tenantUlid = ulid();
    const slugBase = tenantName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    const slug = `${slugBase || 'tenant'}-${tenantUlid.slice(-8).toLowerCase()}`;

    const tenant = await app.repos.tenants.create({
      ulid: tenantUlid,
      name: tenantName,
      slug,
      planId: plan.id,
      status: 'active',
      locale,
      timezone,
      quotaLimits: null,
      metadata: { region },
    });

    const user = await app.repos.users.create({
      tenantId: tenant.id,
      email,
      passwordHash: hashPassword(password),
      fullName,
      role: 'owner',
      status: 'active',
    });

    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const resolvedPrice = app.services.pricing.resolvePlanPrice(plan, tenant, region, locale);
    const checkout = await app.services.billing.checkout({
      tenantId: tenant.id,
      planCode: plan.code,
      region: resolvedPrice?.region ?? region,
      currency: resolvedPrice?.currency ?? 'USD',
      amountCents: resolvedPrice?.amountCents ?? 0,
    });

    await app.repos.tenantSubscriptions.upsert({
      tenantId: tenant.id,
      planId: plan.id,
      billingStatus: checkout.billingStatus,
      billingProviderRef: checkout.providerRef,
      currentPeriodStart: nowUtc6(),
      currentPeriodEnd: toMySqlUtc6(periodEnd),
    });

    const initialApiKey = `sp_live_${randomBytes(24).toString('hex')}`;
    const keyHash = app.compute.sha256(Buffer.from(initialApiKey, 'utf8'));
    await app.repos.apiKeys.create({
      tenantId: tenant.id,
      name: 'default-owner-key',
      keyPrefix: initialApiKey.slice(0, 12),
      keyHash,
      scopes: ['*'],
      status: 'active',
      expiresAt: null,
    });

    const session = await app.services.sessionAuth.createSession(user.id);

    return new Response(
      JSON.stringify({
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          tenantId: user.tenantId,
        },
        tenant: {
          id: tenant.id,
          name: tenant.name,
          locale: tenant.locale,
          timezone: tenant.timezone,
          planId: tenant.planId,
        },
        initialApiKey,
      }),
      {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': buildSessionCookie(session.token),
        },
      },
    );
  } catch (err) {
    return handleApiError(err, reqLoc.locale);
  }
}
