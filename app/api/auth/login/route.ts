import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import { buildSessionCookie, verifyPassword } from '../../../../src/application/services/session-auth';
import { getApp } from '../../../../src/bootstrap';
import { ForbiddenError, UnauthorizedError, ValidationError } from '../../../../src/lib/errors';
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
    if (!email || !password) {
      throw new ValidationError('Email and password are required');
    }

    const user = await app.repos.users.findByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new UnauthorizedError('Invalid email or password');
    }
    if (user.status !== 'active') {
      throw new ForbiddenError('User is not active');
    }

    const tenant = await app.repos.tenants.findById(user.tenantId);
    if (!tenant || tenant.status !== 'active') {
      throw new ForbiddenError('Tenant is not active');
    }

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
      }),
      {
        status: 200,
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
