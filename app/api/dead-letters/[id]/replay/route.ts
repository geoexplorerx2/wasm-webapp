import { resolveRequestLocalization } from '../../../../../src/application/services/localization';
import { ValidationError } from '../../../../../src/lib/errors';
import { authenticateRequest, handleApiError } from '../../../../../src/presentation/api-helpers';

/**
 * One-click dead-letter replay endpoint (supports API key or session cookie auth).
 * URL: POST /api/dead-letters/:id/replay
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  let locale: string | undefined = resolveRequestLocalization(request).locale;
  try {
    const { id } = await context.params;
    const normalized = id.trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(normalized)) {
      throw new ValidationError('Invalid dead-letter id (expected 32-char hex UUID)');
    }

    const url = new URL(request.url);
    const deadLetterCreatedAt = url.searchParams.get('createdAt')?.trim() || undefined;
    const eventCreatedAt = url.searchParams.get('eventCreatedAt')?.trim() || undefined;

    const { app, auth, loc } = await authenticateRequest(request, 'dead_letters:replay');
    locale = loc.locale;
    const result = await app.useCases.replayDeadLetter.execute(normalized, auth.tenantId, {
      deadLetterCreatedAt,
      eventCreatedAt,
    });
    return Response.json(result, { status: 202 });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
