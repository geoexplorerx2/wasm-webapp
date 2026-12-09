import { getApp } from '../../../../../src/bootstrap';
import { AppError, ValidationError } from '../../../../../src/lib/errors';

/**
 * One-click dead-letter replay endpoint.
 * URL: POST /api/dead-letters/:id/replay
 */
export async function POST(
  _request: Request,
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
    const result = await app.useCases.replayDeadLetter.execute(normalized);
    return Response.json(result, { status: 202 });
  } catch (err) {
    if (err instanceof AppError) {
      return Response.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return Response.json({ error: 'INTERNAL', message: 'Internal server error' }, { status: 500 });
  }
}
