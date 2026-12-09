import { getApp } from '../../../../src/bootstrap';
import { AppError } from '../../../../src/lib/errors';

/**
 * Inbound webhook ingestion endpoint.
 * URL: POST /api/webhooks/:endpointKey
 *
 * The `endpointKey` is the opaque ULID stored in endpoints.endpoint_key and is
 * used by IngestWebhookUseCase to resolve the endpoint + tenant.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ endpointKey: string }> },
): Promise<Response> {
  const { endpointKey } = await context.params;

  const app = await getApp();
  const body = Buffer.from(await request.arrayBuffer());

  const headers: Record<string, string | string[]> = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  const sourceIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

  try {
    const result = await app.useCases.ingest.execute({
      endpointKey,
      method: request.method,
      headers,
      body,
      sourceIp,
    });

    return Response.json(
      {
        eventId: result.eventId,
        duplicate: result.duplicate,
        signatureStatus: result.signatureStatus,
        queuedDeliveries: result.queuedDeliveries,
      },
      { status: result.duplicate ? 200 : 202 },
    );
  } catch (err) {
    if (err instanceof AppError) {
      return Response.json({ error: err.code, message: err.message }, { status: err.status });
    }
    return Response.json({ error: 'INTERNAL', message: 'Internal server error' }, { status: 500 });
  }
}
