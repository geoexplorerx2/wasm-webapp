import { resolveRequestLocalization } from '../../../src/application/services/localization';
import type { EndpointStatus } from '../../../src/domain/entities';
import { mapRateLimit, mapRetryPolicy } from '../../../src/infrastructure/db/json-mappers';
import { NotFoundError, ValidationError } from '../../../src/lib/errors';
import { assertSafeDestinationUrl } from '../../../src/lib/ssrf';
import {
  authenticateRequest,
  handleApiError,
  parseJsonBody,
  serializeDestination,
} from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'destinations:read');
    locale = loc.locale;
    const items = await app.repos.destinations.listByTenant(auth.tenantId);
    return Response.json({ items: items.map((d) => serializeDestination(d, loc)) });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function POST(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'destinations:write');
    locale = loc.locale;
    const body = await parseJsonBody(request);

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const url = typeof body.url === 'string' ? body.url.trim() : '';
    if (!name) throw new ValidationError('name is required');
    if (!url) throw new ValidationError('url is required');

    try {
      await assertSafeDestinationUrl(url);
    } catch (err) {
      throw new ValidationError(err instanceof Error ? err.message : 'Invalid destination URL');
    }

    const tenant = await app.repos.tenants.findById(auth.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');
    const plan = tenant.planId ? await app.repos.plans.findById(tenant.planId) : null;

    await app.services.quota.assertCanCreateDestination(tenant, plan);
    const quota = app.services.quota.resolveEffectiveQuotas(tenant, plan);

    const filterRuleId = typeof body.filterRuleId === 'number' ? body.filterRuleId : null;
    const validationRuleId = typeof body.validationRuleId === 'number' ? body.validationRuleId : null;
    const transformRuleId = typeof body.transformRuleId === 'number' ? body.transformRuleId : null;
    if (filterRuleId !== null) {
      const rule = await app.repos.rules.findById(filterRuleId);
      if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid filterRuleId');
    }
    if (validationRuleId !== null) {
      const rule = await app.repos.rules.findById(validationRuleId);
      if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid validationRuleId');
    }
    if (transformRuleId !== null) {
      const rule = await app.repos.rules.findById(transformRuleId);
      if (!rule || rule.tenantId !== auth.tenantId || rule.kind !== 'transform') {
        throw new ValidationError('Invalid transformRuleId');
      }
    }

    const signingAlgorithm = typeof body.signingAlgorithm === 'string' ? body.signingAlgorithm : 'none';
    const signingSecret = typeof body.signingSecret === 'string' ? body.signingSecret : null;
    const signingSecretEnc = signingSecret ? app.services.cipher.encrypt(Buffer.from(signingSecret, 'utf8')) : null;
    const signingSecretKid = signingSecretEnc ? app.services.cipher.keyId : null;

    const requestedMaxBytes =
      typeof body.maxPayloadBytes === 'number' && body.maxPayloadBytes > 0
        ? Math.trunc(body.maxPayloadBytes)
        : Math.min(1_048_576, quota.maxPayloadBytes);
    if (requestedMaxBytes > quota.maxPayloadBytes) {
      throw new ValidationError(`maxPayloadBytes exceeds plan limit (${quota.maxPayloadBytes})`);
    }

    const status: EndpointStatus = body.status === 'paused' ? 'paused' : 'active';
    const created = await app.repos.destinations.create({
      tenantId: auth.tenantId,
      name,
      url,
      method: typeof body.method === 'string' ? body.method.toUpperCase() : 'POST',
      customHeaders: body.customHeaders ?? null,
      signingAlgorithm,
      signingSecretEnc,
      signingSecretKid,
      signatureHeader: typeof body.signatureHeader === 'string' ? body.signatureHeader : null,
      filterRuleId,
      validationRuleId,
      transformRuleId,
      retryPolicy: mapRetryPolicy(body.retryPolicy),
      timeoutMs: typeof body.timeoutMs === 'number' && body.timeoutMs > 0 ? Math.trunc(body.timeoutMs) : 10_000,
      rateLimit: mapRateLimit(body.rateLimit),
      maxPayloadBytes: requestedMaxBytes,
      status,
      metadata: body.metadata ?? null,
    });

    return Response.json(serializeDestination(created, loc), { status: 201 });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
