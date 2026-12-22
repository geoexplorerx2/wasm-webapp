import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import type { Destination } from '../../../../src/domain/entities';
import { mapRateLimit, mapRetryPolicy } from '../../../../src/infrastructure/db/json-mappers';
import { NotFoundError, ValidationError } from '../../../../src/lib/errors';
import { assertSafeDestinationUrl } from '../../../../src/lib/ssrf';
import {
  authenticateRequest,
  handleApiError,
  parseJsonBody,
  parsePositiveIntId,
  serializeDestination,
} from '../../../../src/presentation/api-helpers';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'destinations:read');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'destination id');
    const item = await app.repos.destinations.findById(id);
    if (!item || item.tenantId !== auth.tenantId || item.status === 'deleted') {
      throw new NotFoundError('Destination not found');
    }
    return Response.json(serializeDestination(item, loc));
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'destinations:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'destination id');
    const body = await parseJsonBody(request);

    const patch: Partial<Omit<Destination, 'id' | 'tenantId' | 'createdAt' | 'updatedAt'>> = {};
    if (typeof body.name === 'string') {
      const name = body.name.trim();
      if (!name) throw new ValidationError('name cannot be empty');
      patch.name = name;
    }
    if (typeof body.url === 'string') {
      const url = body.url.trim();
      try {
        await assertSafeDestinationUrl(url);
      } catch (err) {
        throw new ValidationError(err instanceof Error ? err.message : 'Invalid destination URL');
      }
      patch.url = url;
    }
    if (typeof body.method === 'string') patch.method = body.method.toUpperCase();
    if (body.customHeaders !== undefined) patch.customHeaders = body.customHeaders;
    if (typeof body.signingAlgorithm === 'string') patch.signingAlgorithm = body.signingAlgorithm;
    if (typeof body.signingSecret === 'string') {
      patch.signingSecretEnc = app.services.cipher.encrypt(Buffer.from(body.signingSecret, 'utf8'));
      patch.signingSecretKid = app.services.cipher.keyId;
    } else if (body.signingSecret === null) {
      patch.signingSecretEnc = null;
      patch.signingSecretKid = null;
    }
    if (body.signatureHeader !== undefined) {
      patch.signatureHeader = typeof body.signatureHeader === 'string' ? body.signatureHeader : null;
    }
    if (body.filterRuleId !== undefined) {
      if (body.filterRuleId === null) {
        patch.filterRuleId = null;
      } else if (typeof body.filterRuleId === 'number') {
        const rule = await app.repos.rules.findById(body.filterRuleId);
        if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid filterRuleId');
        patch.filterRuleId = body.filterRuleId;
      }
    }
    if (body.validationRuleId !== undefined) {
      if (body.validationRuleId === null) {
        patch.validationRuleId = null;
      } else if (typeof body.validationRuleId === 'number') {
        const rule = await app.repos.rules.findById(body.validationRuleId);
        if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid validationRuleId');
        patch.validationRuleId = body.validationRuleId;
      }
    }
    if (body.transformRuleId !== undefined) {
      if (body.transformRuleId === null) {
        patch.transformRuleId = null;
      } else if (typeof body.transformRuleId === 'number') {
        const rule = await app.repos.rules.findById(body.transformRuleId);
        if (!rule || rule.tenantId !== auth.tenantId || rule.kind !== 'transform') {
          throw new ValidationError('Invalid transformRuleId');
        }
        patch.transformRuleId = body.transformRuleId;
      }
    }
    if (body.retryPolicy !== undefined) patch.retryPolicy = mapRetryPolicy(body.retryPolicy);
    if (typeof body.timeoutMs === 'number' && body.timeoutMs > 0) patch.timeoutMs = Math.trunc(body.timeoutMs);
    if (body.rateLimit !== undefined) patch.rateLimit = mapRateLimit(body.rateLimit);
    if (typeof body.maxPayloadBytes === 'number' && body.maxPayloadBytes > 0) {
      const requestedMax = Math.trunc(body.maxPayloadBytes);
      const tenant = await app.repos.tenants.findById(auth.tenantId);
      if (!tenant) throw new NotFoundError('Tenant not found');
      const plan = tenant.planId ? await app.repos.plans.findById(tenant.planId) : null;
      const quota = app.services.quota.resolveEffectiveQuotas(tenant, plan);
      if (requestedMax > quota.maxPayloadBytes) {
        throw new ValidationError(`maxPayloadBytes exceeds plan limit (${quota.maxPayloadBytes})`);
      }
      patch.maxPayloadBytes = requestedMax;
    }
    if (body.status === 'active' || body.status === 'paused') patch.status = body.status;
    if (body.metadata !== undefined) patch.metadata = body.metadata;

    const updated = await app.repos.destinations.update(id, auth.tenantId, patch);
    if (!updated) throw new NotFoundError('Destination not found');
    return Response.json(serializeDestination(updated, loc));
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'destinations:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'destination id');
    const deleted = await app.repos.destinations.softDelete(id, auth.tenantId);
    if (!deleted) throw new NotFoundError('Destination not found');
    return Response.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
