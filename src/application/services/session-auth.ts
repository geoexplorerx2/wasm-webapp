import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { UserRole } from '../../domain/entities';
import type { ComputeAdapter } from '../../domain/ports/compute';
import type { TenantRepository, UserRepository, UserSessionRepository } from '../../domain/ports/repositories';
import { nowUtc6, toMySqlUtc6 } from '../../lib/datetime';
import { ForbiddenError, UnauthorizedError } from '../../lib/errors';

export const SESSION_COOKIE_NAME = 'sp_session';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type AuthenticatedSession = {
  userId: number;
  tenantId: number;
  email: string;
  fullName: string;
  role: UserRole;
  locale: string;
  timezone: string;
};

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = scryptSync(password, salt, 64);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function extractSessionToken(headers: Headers): string | null {
  const cookieHeader = headers.get('cookie');
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (name === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(token: string, maxAgeSeconds = SESSION_TTL_SECONDS): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (process.env.NODE_ENV === 'production') {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export class SessionAuthService {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: UserSessionRepository,
    private readonly tenants: TenantRepository,
    private readonly compute: ComputeAdapter,
  ) {}

  async createSession(userId: number): Promise<{ token: string; expiresAt: string }> {
    const token = randomBytes(32).toString('hex');
    const tokenHash = this.compute.sha256(Buffer.from(token, 'utf8'));
    const expiresAt = toMySqlUtc6(new Date(Date.now() + SESSION_TTL_SECONDS * 1000));
    await this.sessions.create({ userId, tokenHash, expiresAt });
    return { token, expiresAt };
  }

  async revokeSession(headers: Headers): Promise<void> {
    const token = extractSessionToken(headers);
    if (!token) return;
    const tokenHash = this.compute.sha256(Buffer.from(token, 'utf8'));
    await this.sessions.deleteByTokenHash(tokenHash);
  }

  async authenticateCookie(headers: Headers): Promise<AuthenticatedSession> {
    const token = extractSessionToken(headers);
    if (!token) {
      throw new UnauthorizedError('Missing session cookie');
    }

    const tokenHash = this.compute.sha256(Buffer.from(token, 'utf8'));
    const session = await this.sessions.findByTokenHash(tokenHash);
    if (!session || session.expiresAt <= nowUtc6()) {
      throw new UnauthorizedError('Invalid or expired session');
    }

    const user = await this.users.findById(session.userId);
    if (!user || user.status !== 'active') {
      throw new UnauthorizedError('User is not active');
    }

    const tenant = await this.tenants.findById(user.tenantId);
    if (!tenant || tenant.status !== 'active') {
      throw new ForbiddenError('Tenant is not active');
    }

    return {
      userId: user.id,
      tenantId: user.tenantId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      locale: tenant.locale,
      timezone: tenant.timezone,
    };
  }
}
