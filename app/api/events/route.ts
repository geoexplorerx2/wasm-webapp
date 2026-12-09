import type { EventStatus } from '../../../src/domain/entities';
import {
  authenticateRequest,
  handleApiError,
  parsePagination,
  serializeEvent,
} from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string | undefined;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'events:read');
    locale = loc.locale;
    const url = new URL(request.url);
    const { limit, offset } = parsePagination(url);
    const endpointIdParam = url.searchParams.get('endpointId');
    const statusParam = url.searchParams.get('status');

    const items = await app.repos.events.listByTenant(auth.tenantId, {
      endpointId: endpointIdParam ? Number(endpointIdParam) : undefined,
      status: statusParam ? (statusParam as EventStatus) : undefined,
      limit,
      offset,
    });

    return Response.json({ items: items.map((ev) => serializeEvent(ev, loc)), limit, offset });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
