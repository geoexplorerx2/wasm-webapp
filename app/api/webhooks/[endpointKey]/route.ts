import { getApp } from '../../../../src/bootstrap';
import { AppError, ValidationError } from '../../../../src/lib/errors';
import { logServerError } from '../../../../src/presentation/api-helpers';

/** Hard transport ceiling (matches highest plan limit: Enterprise 10 MiB). */
const MAX_INGEST_BODY_BYTES = 10 * 1024 * 1024;

async function readBoundedBody(request: Request, maxBytes: number): Promise<Buffer> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader) {
    const declared = Number.parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new ValidationError(`Payload exceeds max allowed transport limit (${maxBytes} bytes)`);
    }
  }

  if (!request.body) {
    return Buffer.alloc(0);
  }

  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ValidationError(`Payload exceeds max allowed transport limit (${maxBytes} bytes)`);
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks, total);
}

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

  try {
    const body = await readBoundedBody(request, MAX_INGEST_BODY_BYTES);
    const app = await getApp();

    const headers: Record<string, string | string[]> = {};
    request.headers.forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });

    const sourceIp =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;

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
    logServerError('webhooks.ingest', err);
    return Response.json({ error: 'INTERNAL', message: 'Internal server error' }, { status: 500 });
  }
}
