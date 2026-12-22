import { resolveRequestLocalization } from '../../../src/application/services/localization';
import type { EndpointStatus } from '../../../src/domain/entities';
import { NotFoundError, ValidationError } from '../../../src/lib/errors';
import { ulid } from '../../../src/lib/uuid';
import {
  authenticateRequest,
  handleApiError,
  parseJsonBody,
  serializeEndpoint,
} from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'endpoints:read');
    locale = loc.locale;
    const items = await app.repos.endpoints.listByTenant(auth.tenantId);
    return Response.json({ items: items.map((e) => serializeEndpoint(e, loc)) });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function POST(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'endpoints:write');
    locale = loc.locale;
    const body = await parseJsonBody(request);

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) throw new ValidationError('name is required');

    const tenant = await app.repos.tenants.findById(auth.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');
    const plan = tenant.planId ? await app.repos.plans.findById(tenant.planId) : null;

    await app.services.quota.assertCanCreateEndpoint(tenant, plan);
    const quota = app.services.quota.resolveEffectiveQuotas(tenant, plan);

    const status: EndpointStatus = body.status === 'paused' ? 'paused' : 'active';
    const signingAlgorithm = typeof body.signingAlgorithm === 'string' ? body.signingAlgorithm : 'none';
    const signingSecret = typeof body.signingSecret === 'string' ? body.signingSecret : null;
    const signingSecretEnc = signingSecret ? app.services.cipher.encrypt(Buffer.from(signingSecret, 'utf8')) : null;
    const signingSecretKid = signingSecretEnc ? app.services.cipher.keyId : null;

    const requestedMaxBytes =
      typeof body.maxPayloadBytes === 'number' && body.maxPayloadBytes > 0
        ? Math.trunc(body.maxPayloadBytes)
        : 262_144;
    if (requestedMaxBytes > quota.maxPayloadBytes) {
      throw new ValidationError(`maxPayloadBytes exceeds plan limit (${quota.maxPayloadBytes})`);
    }

    const created = await app.repos.endpoints.create({
      tenantId: auth.tenantId,
      name,
      endpointKey: ulid(),
      status,
      signingAlgorithm,
      signingSecretEnc,
      signingSecretKid,
      signatureHeader: typeof body.signatureHeader === 'string' ? body.signatureHeader : null,
      verificationConfig: body.verificationConfig ?? null,
      idempotencyHeader: typeof body.idempotencyHeader === 'string' ? body.idempotencyHeader : null,
      maxPayloadBytes: requestedMaxBytes,
      ingestTimeoutMs:
        typeof body.ingestTimeoutMs === 'number' && body.ingestTimeoutMs > 0
          ? Math.trunc(body.ingestTimeoutMs)
          : 5000,
      metadata: body.metadata ?? null,
    });

    return Response.json(serializeEndpoint(created, loc), { status: 201 });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
