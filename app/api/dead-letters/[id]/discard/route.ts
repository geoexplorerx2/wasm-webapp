import { extractApiKeyToken } from '../../../../../src/application/services/api-key-auth';
import { getApp } from '../../../../../src/bootstrap';
import { AppError, ValidationError } from '../../../../../src/lib/errors';

/**
 * Discard a pending dead-letter entry without replaying (requires API key auth).
 * URL: POST /api/dead-letters/:id/discard
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  const normalized = id.trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(normalized)) {
    const err = new ValidationError('Invalid dead-letter id (expected 32-char hex UUID)');
    return Response.json({ error: err.code, message: err.message }, { status: err.status });
  }

  try {
    const app = await getApp();
    const token = extractApiKeyToken(request.headers);
    const auth = await app.services.apiKeyAuth.authenticate(token, 'dead_letters:discard');
    const result = await app.useCases.discardDeadLetter.execute(normalized, auth.tenantId);
    return Response.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof AppError) {
      return Response.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return Response.json({ error: 'INTERNAL', message: 'Internal server error' }, { status: 500 });
  }
}
