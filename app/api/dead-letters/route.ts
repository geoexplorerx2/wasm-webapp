import type { DeadLetterStatus } from '../../../src/domain/entities';
import { authenticateRequest, handleApiError, parsePagination } from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  try {
    const { app, auth } = await authenticateRequest(request, 'dead_letters:read');
    const url = new URL(request.url);
    const { limit, offset } = parsePagination(url);
    const statusParam = url.searchParams.get('status');
    const destinationIdParam = url.searchParams.get('destinationId');

    const items = await app.repos.deadLetters.listByTenant(auth.tenantId, {
      status: statusParam ? (statusParam as DeadLetterStatus) : undefined,
      destinationId: destinationIdParam ? Number(destinationIdParam) : undefined,
      limit,
      offset,
    });

    return Response.json({ items, limit, offset });
  } catch (err) {
    return handleApiError(err);
  }
}
