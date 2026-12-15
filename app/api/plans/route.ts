import { resolveRequestLocalization } from '../../../src/application/services/localization';
import { NotFoundError } from '../../../src/lib/errors';
import { authenticateRequest, handleApiError } from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'plans:read');
    locale = loc.locale;

    const tenant = await app.repos.tenants.findById(auth.tenantId);
    if (!tenant) throw new NotFoundError('Tenant not found');

    const regionParam = new URL(request.url).searchParams.get('region');
    const region = app.services.pricing.resolveRegion(
      { locale: loc.locale, metadata: tenant.metadata },
      regionParam,
    );
    const plans = await app.repos.plans.listActive();

    return Response.json({
      region,
      locale: loc.locale,
      items: plans.map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        description: p.description,
        quotaLimits: p.quotaLimits,
        dbaasLimits: p.dbaasLimits,
        price: app.services.pricing.resolvePlanPrice(p, tenant, regionParam, loc.locale),
        basePrice: p.price,
      })),
    });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
