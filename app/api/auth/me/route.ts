import { resolveRequestLocalization } from '../../../../src/application/services/localization';
import { getApp } from '../../../../src/bootstrap';
import { handleApiError } from '../../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  const reqLoc = resolveRequestLocalization(request);
  try {
    const app = await getApp();
    const session = await app.services.sessionAuth.authenticateCookie(request.headers);
    const tenant = await app.repos.tenants.findById(session.tenantId);

    return Response.json({
      user: {
        id: session.userId,
        email: session.email,
        fullName: session.fullName,
        role: session.role,
        tenantId: session.tenantId,
      },
      tenant: tenant
        ? {
            id: tenant.id,
            name: tenant.name,
            locale: tenant.locale,
            timezone: tenant.timezone,
            planId: tenant.planId,
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err, reqLoc.locale);
  }
}
