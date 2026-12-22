import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import type { Endpoint } from '../../../../src/domain/entities';
import { NotFoundError, ValidationError } from '../../../../src/lib/errors';
import {
  authenticateRequest,
  handleApiError,
  parseJsonBody,
  parsePositiveIntId,
  serializeEndpoint,
} from '../../../../src/presentation/api-helpers';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'endpoints:read');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'endpoint id');
    const item = await app.repos.endpoints.findById(id);
    if (!item || item.tenantId !== auth.tenantId || item.status === 'deleted') {
      throw new NotFoundError('Endpoint not found');
    }
    return Response.json(serializeEndpoint(item, loc));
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
    const { app, auth, loc } = await authenticateRequest(request, 'endpoints:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'endpoint id');
    const body = await parseJsonBody(request);

    const patch: Partial<Omit<Endpoint, 'id' | 'tenantId' | 'endpointKey' | 'createdAt' | 'updatedAt'>> = {};
    if (typeof body.name === 'string') {
      const name = body.name.trim();
      if (!name) throw new ValidationError('name cannot be empty');
      patch.name = name;
    }
    if (body.status === 'active' || body.status === 'paused') {
      patch.status = body.status;
    }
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
    if (body.verificationConfig !== undefined) patch.verificationConfig = body.verificationConfig;
    if (body.idempotencyHeader !== undefined) {
      patch.idempotencyHeader = typeof body.idempotencyHeader === 'string' ? body.idempotencyHeader : null;
    }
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
    if (typeof body.ingestTimeoutMs === 'number' && body.ingestTimeoutMs > 0) {
      patch.ingestTimeoutMs = Math.trunc(body.ingestTimeoutMs);
    }
    if (body.metadata !== undefined) patch.metadata = body.metadata;

    const updated = await app.repos.endpoints.update(id, auth.tenantId, patch);
    if (!updated) throw new NotFoundError('Endpoint not found');
    return Response.json(serializeEndpoint(updated, loc));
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
    const { app, auth, loc } = await authenticateRequest(request, 'endpoints:write');
    locale = loc.locale;
    const id = parsePositiveIntId((await context.params).id, 'endpoint id');
    const deleted = await app.repos.endpoints.softDelete(id, auth.tenantId);
    if (!deleted) throw new NotFoundError('Endpoint not found');
    return Response.json({ deleted: true });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
