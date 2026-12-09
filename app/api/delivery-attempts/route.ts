import type { AttemptStatus } from '../../../src/domain/entities';
import { ValidationError } from '../../../src/lib/errors';
import {
  authenticateRequest,
  handleApiError,
  parsePagination,
  serializeAttempt,
} from '../../../src/presentation/api-helpers';

export async function GET(request: Request): Promise<Response> {
  let locale: string | undefined;
  try {
    const { app, auth, loc } = await authenticateRequest(request, 'delivery_attempts:read');
    locale = loc.locale;
    const url = new URL(request.url);
    const { limit, offset } = parsePagination(url);
    const eventIdParam = url.searchParams.get('eventId');
    const destinationIdParam = url.searchParams.get('destinationId');
    const statusParam = url.searchParams.get('status');

    let eventId: string | undefined;
    if (eventIdParam) {
      const normalized = eventIdParam.trim().toLowerCase();
      if (!/^[0-9a-f]{32}$/.test(normalized)) {
        throw new ValidationError('Invalid eventId (expected 32-char hex UUID)');
      }
      eventId = normalized;
    }

    const items = await app.repos.attempts.listByTenant(auth.tenantId, {
      eventId,
      destinationId: destinationIdParam ? Number(destinationIdParam) : undefined,
      status: statusParam ? (statusParam as AttemptStatus) : undefined,
      limit,
      offset,
    });

    return Response.json({ items: items.map((a) => serializeAttempt(a, loc)), limit, offset });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
