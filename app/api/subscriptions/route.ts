import { resolveRequestLocalization } from '../../../src/application/services/localization';
import { mapRateLimit, mapRetryPolicy } from '../../../src/infrastructure/db/json-mappers';
import { ValidationError } from '../../../src/lib/errors';
import { authenticateRequest, handleApiError, parseJsonBody } from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'subscriptions:read');
    locale = loc.locale;
    const url = new URL(request.url);
    const endpointIdParam = url.searchParams.get('endpointId');
    const destinationIdParam = url.searchParams.get('destinationId');
    const filter = {
      endpointId: endpointIdParam ? Number(endpointIdParam) : undefined,
      destinationId: destinationIdParam ? Number(destinationIdParam) : undefined,
    };
    const items = await app.repos.subscriptions.listByTenant(auth.tenantId, filter);
    return Response.json({ items });
  } catch (err) {
    return handleApiError(err, locale);
  }
}

export async function POST(request: Request): Promise<Response> {
  let locale: string = resolveRequestLocalization(request).locale;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'subscriptions:write');
    locale = loc.locale;
    const body = await parseJsonBody(request);

    const endpointId = typeof body.endpointId === 'number' ? Math.trunc(body.endpointId) : 0;
    const destinationId = typeof body.destinationId === 'number' ? Math.trunc(body.destinationId) : 0;
    if (endpointId <= 0 || destinationId <= 0) {
      throw new ValidationError('endpointId and destinationId are required positive integers');
    }

    const [endpoint, destination] = await Promise.all([
      app.repos.endpoints.findById(endpointId),
      app.repos.destinations.findById(destinationId),
    ]);
    if (!endpoint || endpoint.tenantId !== auth.tenantId || endpoint.status === 'deleted') {
      throw new ValidationError('Invalid endpointId');
    }
    if (!destination || destination.tenantId !== auth.tenantId || destination.status === 'deleted') {
      throw new ValidationError('Invalid destinationId');
    }

    const filterRuleId = typeof body.filterRuleId === 'number' ? body.filterRuleId : null;
    const validationRuleId = typeof body.validationRuleId === 'number' ? body.validationRuleId : null;
    const transformRuleId = typeof body.transformRuleId === 'number' ? body.transformRuleId : null;
    if (filterRuleId !== null) {
      const rule = await app.repos.rules.findById(filterRuleId);
      if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid filterRuleId');
    }
    if (validationRuleId !== null) {
      const rule = await app.repos.rules.findById(validationRuleId);
      if (!rule || rule.tenantId !== auth.tenantId) throw new ValidationError('Invalid validationRuleId');
    }
    if (transformRuleId !== null) {
      const rule = await app.repos.rules.findById(transformRuleId);
      if (!rule || rule.tenantId !== auth.tenantId || rule.kind !== 'transform') {
        throw new ValidationError('Invalid transformRuleId');
      }
    }

    const created = await app.repos.subscriptions.create({
      tenantId: auth.tenantId,
      endpointId,
      destinationId,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : true,
      filterRuleId,
      validationRuleId,
      transformRuleId,
      retryPolicy: body.retryPolicy ? mapRetryPolicy(body.retryPolicy) : null,
      rateLimit: mapRateLimit(body.rateLimit),
    });

    return Response.json(created, { status: 201 });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
