import { extractApiKeyToken, type AuthenticatedKey } from '../application/services/api-key-auth';
import {
  formatTimestamp,
  localizeError,
  localizeStatus,
  resolveRequestLocalization,
  type ResolvedLocalization,
} from '../application/services/localization';
import { getApp, type AppContext } from '../bootstrap';
import type { DeadLetterEvent, DeliveryAttempt, Destination, Endpoint, UserRole, WebhookEvent } from '../domain/entities';
import { AppError, ConflictError, ForbiddenError, ValidationError } from '../lib/errors';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const ROLE_SCOPES: Record<UserRole, readonly string[]> = {
  owner: ['*'],
  admin: [
    'plans:read',
    'tenant:read',
    'tenant:write',
    'endpoints:read',
    'endpoints:write',
    'destinations:read',
    'destinations:write',
    'rules:read',
    'rules:write',
    'subscriptions:read',
    'subscriptions:write',
    'events:read',
    'delivery_attempts:read',
    'dead_letters:read',
    'dead_letters:replay',
    'dead_letters:discard',
  ],
  member: [
    'plans:read',
    'tenant:read',
    'endpoints:read',
    'destinations:read',
    'rules:read',
    'subscriptions:read',
    'events:read',
    'delivery_attempts:read',
    'dead_letters:read',
  ],
};

function assertSessionRoleAuthorized(role: UserRole, requiredScope: string): void {
  const allowed = ROLE_SCOPES[role] ?? [];
  if (allowed.includes('*') || allowed.includes(requiredScope)) {
    return;
  }
  throw new ForbiddenError(`Role '${role}' lacks permission for scope: ${requiredScope}`);
}

function getExpectedOrigin(request: Request): string | null {
  try {
    const reqUrl = new URL(request.url);
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const host = forwardedHost || request.headers.get('host')?.trim();
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || reqUrl.protocol.replace(':', '');
    if (host) {
      return `${proto}://${host}`.toLowerCase();
    }
    return reqUrl.origin.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Verifies same-origin intent for cookie-authenticated state-changing requests
 * to defend against CSRF alongside SameSite=Lax session cookies.
 */
export function assertSameOriginForCookieAuth(request: Request): void {
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) return;

  const secFetchSite = request.headers.get('sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    throw new ForbiddenError('Cross-site request blocked');
  }

  const expectedOrigin = getExpectedOrigin(request);
  const originHeader = request.headers.get('origin')?.trim();
  if (originHeader) {
    let originNorm: string;
    try {
      originNorm = new URL(originHeader).origin.toLowerCase();
    } catch {
      throw new ForbiddenError('Invalid Origin header');
    }
    if (!expectedOrigin || originNorm !== expectedOrigin) {
      throw new ForbiddenError('Cross-origin request blocked');
    }
    return;
  }

  const refererHeader = request.headers.get('referer')?.trim();
  if (refererHeader) {
    let refererOrigin: string;
    try {
      refererOrigin = new URL(refererHeader).origin.toLowerCase();
    } catch {
      throw new ForbiddenError('Invalid Referer header');
    }
    if (!expectedOrigin || refererOrigin !== expectedOrigin) {
      throw new ForbiddenError('Cross-origin request blocked');
    }
    return;
  }

  if (process.env.NODE_ENV === 'production') {
    const hasCustomHeader =
      request.headers.get('x-requested-with') !== null ||
      request.headers.get('x-csrf-protection') !== null;
    if (!hasCustomHeader) {
      throw new ForbiddenError('Missing Origin header for cookie-authenticated mutation');
    }
  }
}

function scrubSecrets(message: string): string {
  return message
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/sp_(?:live|dev)_[a-f0-9]+/gi, 'sp_[REDACTED]');
}

/** Logs unexpected server errors without leaking headers, tokens, or payloads. */
export function logServerError(context: string, err: unknown): void {
  if (err instanceof Error) {
    const maybeCode = (err as { code?: unknown }).code;
    console.error(`[error] ${context}`, {
      name: err.name,
      message: scrubSecrets(err.message),
      ...(typeof maybeCode === 'string' || typeof maybeCode === 'number' ? { code: maybeCode } : {}),
    });
    return;
  }
  console.error(`[error] ${context}`, { message: scrubSecrets(String(err)) });
}

export type LocalizationContext = {
  locale?: string | null;
  timezone?: string | null;
};

export type RequestAuth = {
  tenantId: number;
  locale: string;
  timezone: string;
  authMode: 'api_key' | 'session';
  apiKeyId?: number;
  scopes?: string[];
  userId?: number;
  email?: string;
  fullName?: string;
  role?: UserRole;
};

export async function authenticateRequest(
  request: Request,
  requiredScope: string,
): Promise<{ app: AppContext; auth: RequestAuth; loc: ResolvedLocalization }> {
  const app = await getApp();
  const token = extractApiKeyToken(request.headers);

  let auth: RequestAuth;
  if (token) {
    const keyAuth: AuthenticatedKey = await app.services.apiKeyAuth.authenticate(token, requiredScope);
    auth = {
      tenantId: keyAuth.tenantId,
      locale: keyAuth.locale,
      timezone: keyAuth.timezone,
      authMode: 'api_key',
      apiKeyId: keyAuth.apiKeyId,
      scopes: keyAuth.scopes,
    };
  } else {
    const session = await app.services.sessionAuth.authenticateCookie(request.headers);
    assertSameOriginForCookieAuth(request);
    assertSessionRoleAuthorized(session.role, requiredScope);
    auth = {
      tenantId: session.tenantId,
      locale: session.locale,
      timezone: session.timezone,
      authMode: 'session',
      userId: session.userId,
      email: session.email,
      fullName: session.fullName,
      role: session.role,
    };
  }

  const loc = resolveRequestLocalization(request, { locale: auth.locale, timezone: auth.timezone });
  return { app, auth, loc };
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

export function handleApiError(err: unknown, locale?: string | null): Response {
  if (err instanceof AppError) {
    return Response.json(
      { error: err.code, message: localizeError(err.code, err.message, locale) },
      { status: err.status },
    );
  }
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (code === 'ER_DUP_ENTRY') {
      const conflict = new ConflictError('Resource already exists');
      return Response.json(
        { error: conflict.code, message: localizeError(conflict.code, conflict.message, locale) },
        { status: conflict.status },
      );
    }
  }
  logServerError('api', err);
  return Response.json(
    { error: 'INTERNAL', message: localizeError('INTERNAL', 'Internal server error', locale) },
    { status: 500 },
  );
}

export function serializeEndpoint(ep: Endpoint, loc?: LocalizationContext) {
  const { signingSecretEnc, ...rest } = ep;
  return {
    ...rest,
    hasSigningSecret: signingSecretEnc !== null,
    statusLabel: localizeStatus(ep.status, loc?.locale),
    createdAtLocal: formatTimestamp(ep.createdAt, loc?.locale, loc?.timezone),
    updatedAtLocal: formatTimestamp(ep.updatedAt, loc?.locale, loc?.timezone),
  };
}

export function serializeDestination(dest: Destination, loc?: LocalizationContext) {
  const { signingSecretEnc, ...rest } = dest;
  return {
    ...rest,
    hasSigningSecret: signingSecretEnc !== null,
    statusLabel: localizeStatus(dest.status, loc?.locale),
    createdAtLocal: formatTimestamp(dest.createdAt, loc?.locale, loc?.timezone),
    updatedAtLocal: formatTimestamp(dest.updatedAt, loc?.locale, loc?.timezone),
  };
}

export function serializeEvent(ev: WebhookEvent, loc?: LocalizationContext) {
  return {
    ...ev,
    payload: ev.payload ? ev.payload.toString('utf8') : null,
    payloadHash: ev.payloadHash ? ev.payloadHash.toString('hex') : null,
    statusLabel: localizeStatus(ev.status, loc?.locale),
    createdAtLocal: formatTimestamp(ev.createdAt, loc?.locale, loc?.timezone),
  };
}

export function serializeAttempt(a: DeliveryAttempt, loc?: LocalizationContext) {
  return {
    ...a,
    requestBody: a.requestBody ? a.requestBody.toString('utf8') : null,
    responseBody: a.responseBody ? a.responseBody.toString('utf8') : null,
    statusLabel: localizeStatus(a.status, loc?.locale),
    createdAtLocal: formatTimestamp(a.createdAt, loc?.locale, loc?.timezone),
    completedAtLocal: formatTimestamp(a.completedAt, loc?.locale, loc?.timezone),
  };
}

export function serializeDeadLetter(dlq: DeadLetterEvent, loc?: LocalizationContext) {
  return {
    ...dlq,
    statusLabel: localizeStatus(dlq.status, loc?.locale),
    createdAtLocal: formatTimestamp(dlq.createdAt, loc?.locale, loc?.timezone),
    replayedAtLocal: formatTimestamp(dlq.replayedAt, loc?.locale, loc?.timezone),
  };
}
