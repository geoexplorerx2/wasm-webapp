import { extractApiKeyToken, type AuthenticatedKey } from '../application/services/api-key-auth';
import { getApp, type AppContext } from '../bootstrap';
import type { DeliveryAttempt, Destination, Endpoint, WebhookEvent } from '../domain/entities';
import { AppError, ConflictError, ValidationError } from '../lib/errors';

export async function authenticateRequest(
  request: Request,
  requiredScope: string,
): Promise<{ app: AppContext; auth: AuthenticatedKey }> {
  const app = await getApp();
  const token = extractApiKeyToken(request.headers);
  const auth = await app.services.apiKeyAuth.authenticate(token, requiredScope);
  return { app, auth };
}

export function parsePositiveIntId(raw: string, label = 'id'): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ValidationError(`Invalid ${label} (expected positive integer)`);
  }
  return n;
}

export async function parseJsonBody(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw new ValidationError('Invalid JSON request body');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

export function parsePagination(url: URL): { limit: number; offset: number } {
  const rawLimit = url.searchParams.get('limit');
  const rawOffset = url.searchParams.get('offset');
  const limit = rawLimit ? Math.max(1, Math.min(100, Number.parseInt(rawLimit, 10) || 50)) : 50;
  const offset = rawOffset ? Math.max(0, Number.parseInt(rawOffset, 10) || 0) : 0;
  return { limit, offset };
}

export function handleApiError(err: unknown): Response {
  if (err instanceof AppError) {
    return Response.json({ error: err.code, message: err.message }, { status: err.status });
  }
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (code === 'ER_DUP_ENTRY') {
      const conflict = new ConflictError('Resource already exists');
      return Response.json({ error: conflict.code, message: conflict.message }, { status: conflict.status });
    }
  }
  return Response.json({ error: 'INTERNAL', message: 'Internal server error' }, { status: 500 });
}

export function serializeEndpoint(ep: Endpoint) {
  const { signingSecretEnc, ...rest } = ep;
  return { ...rest, hasSigningSecret: signingSecretEnc !== null };
}

export function serializeDestination(dest: Destination) {
  const { signingSecretEnc, ...rest } = dest;
  return { ...rest, hasSigningSecret: signingSecretEnc !== null };
}

export function serializeEvent(ev: WebhookEvent) {
  return {
    ...ev,
    payload: ev.payload ? ev.payload.toString('utf8') : null,
    payloadHash: ev.payloadHash ? ev.payloadHash.toString('hex') : null,
  };
}

export function serializeAttempt(a: DeliveryAttempt) {
  return {
    ...a,
    requestBody: a.requestBody ? a.requestBody.toString('utf8') : null,
    responseBody: a.responseBody ? a.responseBody.toString('utf8') : null,
  };
}
