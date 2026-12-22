import { randomBytes } from 'node:crypto';
import type { ResultSetHeader } from 'mysql2/promise';
import { resolveSupportedLocale, normalizeTimezone } from '../../../../i18n';
import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import {
  buildSessionCookie,
  hashPassword,
  SESSION_TTL_SECONDS,
} from '../../../../src/application/services/session-auth';
import { getApp } from '../../../../src/bootstrap';
import { nowUtc6, toMySqlUtc6 } from '../../../../src/lib/datetime';
import { ConflictError, NotFoundError, ValidationError } from '../../../../src/lib/errors';
import { ulid } from '../../../../src/lib/uuid';
import {
  assertSameOriginForCookieAuth,
  handleApiError,
  parseJsonBody,
} from '../../../../src/presentation/api-helpers';

export async function POST(request: Request): Promise<Response> {
  const reqLoc = resolveRequestLocalization(request);
  try {
    assertSameOriginForCookieAuth(request);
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

    const resolvedPrice = app.services.pricing.resolvePlanPrice(
      plan,
      { locale, metadata: { region } },
      region,
      locale,
    );
    const checkout = await app.services.billing.checkout({
      tenantId: 0,
      planCode: plan.code,
      region: resolvedPrice?.region ?? region,
      currency: resolvedPrice?.currency ?? 'USD',
      amountCents: resolvedPrice?.amountCents ?? 0,
    });

    const initialApiKey = `sp_live_${randomBytes(24).toString('hex')}`;
    const keyHash = app.compute.sha256(Buffer.from(initialApiKey, 'utf8'));
    const sessionToken = randomBytes(32).toString('hex');
    const sessionTokenHash = app.compute.sha256(Buffer.from(sessionToken, 'utf8'));
    const now = new Date();
    const periodStart = nowUtc6();
    const periodEnd = toMySqlUtc6(new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000));
    const sessionExpiresAt = toMySqlUtc6(new Date(now.getTime() + SESSION_TTL_SECONDS * 1000));

    const conn = await app.pool.getConnection();
    let tenantId: number;
    let userId: number;
    try {
      await conn.beginTransaction();

      const [tenantRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO tenants (ulid, name, slug, plan_id, status, locale, timezone, quota_limits, metadata)
         VALUES (?,?,?,?,?,?,?,?,?)`,
        [
          tenantUlid,
          tenantName,
          slug,
          plan.id,
          'active',
          locale,
          timezone,
          null,
          JSON.stringify({ region }),
        ],
      );
      tenantId = tenantRes.insertId;

      const [userRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO users (tenant_id, email, password_hash, full_name, role, status)
         VALUES (?,?,?,?,?,?)`,
        [tenantId, email, hashPassword(password), fullName, 'owner', 'active'],
      );
      userId = userRes.insertId;

      await conn.execute<ResultSetHeader>(
        `INSERT INTO tenant_subscriptions
           (tenant_id, plan_id, billing_status, billing_provider_ref, current_period_start, current_period_end)
         VALUES (?,?,?,?,?,?)`,
        [tenantId, plan.id, checkout.billingStatus, checkout.providerRef, periodStart, periodEnd],
      );

      await conn.execute<ResultSetHeader>(
        `INSERT INTO api_keys (tenant_id, name, key_prefix, key_hash, scopes, status, expires_at)
         VALUES (?,?,?,?,?,?,?)`,
        [tenantId, 'default-owner-key', initialApiKey.slice(0, 12), keyHash, JSON.stringify(['*']), 'active', null],
      );

      await conn.execute<ResultSetHeader>(
        `INSERT INTO user_sessions (user_id, token_hash, expires_at)
         VALUES (?,?,?)`,
        [userId, sessionTokenHash, sessionExpiresAt],
      );

      await conn.commit();
    } catch (txErr) {
      await conn.rollback();
      throw txErr;
    } finally {
      conn.release();
    }

    return new Response(
      JSON.stringify({
        user: {
          id: userId,
          email,
          fullName,
          role: 'owner',
          tenantId,
        },
        tenant: {
          id: tenantId,
          name: tenantName,
          locale,
          timezone,
          planId: plan.id,
        },
        initialApiKey,
      }),
      {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': buildSessionCookie(sessionToken),
        },
      },
    );
  } catch (err) {
    return handleApiError(err, reqLoc.locale);
  }
}
