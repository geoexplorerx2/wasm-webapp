import { resolveRequestLocalization } from '../../../../../src/application/services/localization';
import { ValidationError } from '../../../../../src/lib/errors';
import { authenticateRequest, handleApiError } from '../../../../../src/presentation/api-helpers';

/**
 * Discard a pending dead-letter entry without replaying (supports API key or session cookie auth).
 * URL: POST /api/dead-letters/:id/discard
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

    const { app, auth, loc } = await authenticateRequest(request, 'dead_letters:discard');
    locale = loc.locale;
    const result = await app.useCases.discardDeadLetter.execute(normalized, auth.tenantId, {
      deadLetterCreatedAt,
    });
    return Response.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err, locale);
  }
}
