/**
 * OpenAPI 3.0.3 specification for the smart_platform HTTP API.
 * Kept in the presentation layer so domain/application layers stay framework-free.
 */
export function buildOpenApiSpec(serverUrl = '/'): Record<string, unknown> {
  return {
    openapi: '3.0.3',
    info: {
      title: 'smart_platform Webhook Management API',
      version: '0.1.0',
      description:
        'Regional multi-tenant Webhook Management Platform API: inbound webhook ingestion, dead-letter replay, and C++/WASM compute diagnostics.',
    },
    servers: [{ url: serverUrl }],
    tags: [
      { name: 'Webhooks', description: 'Inbound webhook ingestion endpoints' },
      { name: 'Dead Letters', description: 'Dead-letter queue inspection and replay' },
      { name: 'Compute', description: 'Server-side C++/WASM compute demo' },
      { name: 'Documentation', description: 'OpenAPI specification' },
    ],
    paths: {
      '/api/webhooks/{endpointKey}': {
        post: {
          tags: ['Webhooks'],
          summary: 'Ingest an inbound webhook event',
          description:
            'Resolves the active endpoint and tenant, enforces tenant rate limits, checks Redis idempotency (when configured on the endpoint), verifies HMAC-SHA256 signature (when configured), stores payload inline in MySQL or offloads to MinIO (>256 KB), persists the webhook_events row, and enqueues delivery jobs for active subscriptions.',
          parameters: [
            {
              name: 'endpointKey',
              in: 'path',
              required: true,
              description: 'Opaque 26-character endpoint ULID (endpoints.endpoint_key).',
              schema: { type: 'string', minLength: 1, maxLength: 26 },
            },
            {
              name: 'x-event-type',
              in: 'header',
              required: false,
              description: 'Optional event type identifier stored on webhook_events.type.',
              schema: { type: 'string', maxLength: 64 },
            },
            {
              name: 'x-forwarded-for',
              in: 'header',
              required: false,
              description: 'Optional client IP (first comma-separated value recorded in metadata.sourceIp).',
              schema: { type: 'string' },
            },
            {
              name: 'x-signature',
              in: 'header',
              required: false,
              description:
                'Hex-encoded HMAC-SHA256 signature. Actual header name is configured per endpoint via endpoints.signature_header.',
              schema: { type: 'string' },
            },
            {
              name: 'idempotency-key',
              in: 'header',
              required: false,
              description:
                'Deduplication key. Actual header name is configured per endpoint via endpoints.idempotency_header.',
              schema: { type: 'string', maxLength: 255 },
            },
          ],
          requestBody: {
            required: false,
            description: 'Raw webhook payload (JSON or binary). Subject to endpoint max_payload_bytes.',
            content: {
              'application/json': {
                schema: { type: 'object', additionalProperties: true },
                example: { hello: 'world' },
              },
              'application/octet-stream': {
                schema: { type: 'string', format: 'binary' },
              },
            },
          },
          responses: {
            '202': {
              description: 'Event accepted and queued for delivery.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/IngestResponse' },
                },
              },
            },
            '200': {
              description: 'Duplicate event detected via idempotency key; skipped.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/IngestResponse' },
                },
              },
            },
            '404': {
              description: 'Unknown/inactive endpoint or missing tenant.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            '422': {
              description: 'Payload exceeds endpoint max_payload_bytes.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            '429': {
              description: 'Tenant rate limit exceeded.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            '500': {
              description: 'Internal server error.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
          },
        },
      },
      '/api/dead-letters/{id}/replay': {
        post: {
          tags: ['Dead Letters'],
          summary: 'Replay a pending dead-letter event',
          description:
            'Marks a pending dead_letter_events row as replayed and enqueues a new delivery attempt (is_replay = 1) onto the BullMQ delivery queue.',
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              description: '32-character lowercase hex UUIDv7 of the dead_letter_events row.',
              schema: { type: 'string', pattern: '^[0-9a-f]{32}$' },
            },
          ],
          responses: {
            '202': {
              description: 'Replay attempt scheduled.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ReplayResponse' },
                },
              },
            },
            '404': {
              description: 'Dead-letter entry or source event not found.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            '409': {
              description: 'Dead-letter entry already resolved (not pending).',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            '422': {
              description: 'Invalid dead-letter id format.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
            '500': {
              description: 'Internal server error.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ErrorResponse' },
                },
              },
            },
          },
        },
      },
      '/api/compute': {
        get: {
          tags: ['Compute'],
          summary: 'Run C++/WASM compute demo function',
          description:
            'Executes either add_scaled(a, b, scale) or fibonacci(n) from server-wasm/compute.wasm.',
          parameters: [
            {
              name: 'op',
              in: 'query',
              required: false,
              description: 'Operation to execute.',
              schema: { type: 'string', enum: ['add', 'fib'], default: 'add' },
            },
            {
              name: 'a',
              in: 'query',
              required: false,
              description: 'First addend when op=add.',
              schema: { type: 'number', default: 0 },
            },
            {
              name: 'b',
              in: 'query',
              required: false,
              description: 'Second addend when op=add.',
              schema: { type: 'number', default: 0 },
            },
            {
              name: 'scale',
              in: 'query',
              required: false,
              description: 'Multiplier when op=add.',
              schema: { type: 'number', default: 1 },
            },
            {
              name: 'n',
              in: 'query',
              required: false,
              description: 'Fibonacci index when op=fib.',
              schema: { type: 'integer', default: 0 },
            },
          ],
          responses: {
            '200': {
              description: 'Computed result.',
              content: {
                'application/json': {
                  schema: {
                    oneOf: [
                      { $ref: '#/components/schemas/ComputeAddResponse' },
                      { $ref: '#/components/schemas/ComputeFibResponse' },
                    ],
                  },
                },
              },
            },
            '500': {
              description: 'WASM module not built or failed to instantiate.',
              content: {
                'application/json': {
                  schema: { $ref: '#/components/schemas/ComputeErrorResponse' },
                },
              },
            },
          },
        },
      },
      '/api/openapi.json': {
        get: {
          tags: ['Documentation'],
          summary: 'Get OpenAPI 3.0.3 specification',
          responses: {
            '200': {
              description: 'OpenAPI JSON document.',
              content: {
                'application/json': {
                  schema: { type: 'object', additionalProperties: true },
                },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        IngestResponse: {
          type: 'object',
          required: ['eventId', 'duplicate', 'signatureStatus', 'queuedDeliveries'],
          properties: {
            eventId: { type: 'string', description: '32-char hex UUIDv7.' },
            duplicate: { type: 'boolean' },
            signatureStatus: {
              type: 'string',
              enum: ['not_required', 'verified', 'failed', 'skipped'],
            },
            queuedDeliveries: { type: 'integer', minimum: 0 },
          },
        },
        ReplayResponse: {
          type: 'object',
          required: ['attemptId'],
          properties: {
            attemptId: { type: 'string', description: '32-char hex UUIDv7 of the scheduled replay attempt.' },
          },
        },
        ComputeAddResponse: {
          type: 'object',
          required: ['op', 'a', 'b', 'scale', 'result'],
          properties: {
            op: { type: 'string', enum: ['add'] },
            a: { type: 'number' },
            b: { type: 'number' },
            scale: { type: 'number' },
            result: { type: 'number' },
          },
        },
        ComputeFibResponse: {
          type: 'object',
          required: ['op', 'n', 'result'],
          properties: {
            op: { type: 'string', enum: ['fib'] },
            n: { type: 'number' },
            result: { type: 'number' },
          },
        },
        ComputeErrorResponse: {
          type: 'object',
          required: ['error', 'detail'],
          properties: {
            error: { type: 'string' },
            detail: { type: 'string' },
          },
        },
        ErrorResponse: {
          type: 'object',
          required: ['error', 'message'],
          properties: {
            error: { type: 'string' },
            message: { type: 'string' },
          },
        },
      },
    },
  };
}
