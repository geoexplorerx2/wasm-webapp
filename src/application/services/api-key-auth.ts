import type { ComputeAdapter } from '../../domain/ports/compute';
import type { ApiKeyRepository, TenantRepository } from '../../domain/ports/repositories';
import { nowUtc6 } from '../../lib/datetime';
import { ForbiddenError, UnauthorizedError } from '../../lib/errors';

export type AuthenticatedKey = {
  apiKeyId: number;
  tenantId: number;
  scopes: string[];
  locale: string;
  timezone: string;
};

const KEY_PREFIX_LEN = 12;

/**
 * Authenticates management API requests using scoped `api_keys` records:
 *   prefix lookup -> constant-time SHA-256 hash check -> status/expiry/tenant/scope checks.
 */
export class ApiKeyAuthService {
  constructor(
    private readonly apiKeys: ApiKeyRepository,
    private readonly tenants: TenantRepository,
    private readonly compute: ComputeAdapter,
  ) {}

  async authenticate(rawToken: string | null | undefined, requiredScope?: string): Promise<AuthenticatedKey> {
    const token = rawToken?.trim() ?? '';
    if (token.length < KEY_PREFIX_LEN) {
      throw new UnauthorizedError('Missing or malformed API key');
    }

    const prefix = token.slice(0, KEY_PREFIX_LEN);
    const candidates = await this.apiKeys.findAllByPrefix(prefix);
    if (candidates.length === 0) {
      throw new UnauthorizedError('Invalid API key');
    }

    const tokenHash = this.compute.sha256(Buffer.from(token, 'utf8'));
    let record = null;
    for (const candidate of candidates) {
      if (this.compute.constantTimeEqual(tokenHash, candidate.keyHash)) {
        record = candidate;
      }
    }
    if (!record) {
      throw new UnauthorizedError('Invalid API key');
    }

    if (record.status !== 'active' || record.revokedAt !== null) {
      throw new UnauthorizedError('API key is not active');
    }

    if (record.expiresAt !== null && record.expiresAt <= nowUtc6()) {
      throw new UnauthorizedError('API key has expired');
    }

    const tenant = await this.tenants.findById(record.tenantId);
    if (!tenant || tenant.status !== 'active') {
      throw new ForbiddenError('Tenant is not active');
    }

    const scopes = Array.isArray(record.scopes) ? record.scopes : [];
    if (requiredScope && !scopes.includes('*') && !scopes.includes(requiredScope)) {
      throw new ForbiddenError(`Missing required scope: ${requiredScope}`);
    }

    void this.apiKeys.touchLastUsed(record.id).catch(() => undefined);

    return {
      apiKeyId: record.id,
      tenantId: record.tenantId,
      scopes,
      locale: tenant.locale,
      timezone: tenant.timezone,
    };
  }
}

export function extractApiKeyToken(headers: Headers): string | null {
  const auth = headers.get('authorization');
  if (auth) {
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (match) return match[1].trim();
  }
  const xApiKey = headers.get('x-api-key');
  return xApiKey ? xApiKey.trim() : null;
}
