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
      { name: 'Auth', description: 'User registration, session login/logout, and current identity' },
      { name: 'Webhooks', description: 'Inbound webhook ingestion endpoints' },
      { name: 'Endpoints', description: 'Inbound endpoint management' },
      { name: 'Destinations', description: 'Outbound destination management' },
      { name: 'Subscriptions', description: 'Endpoint-to-destination subscription routing' },
      { name: 'Rules', description: 'Filter, validation, and transform rule ASTs' },
      { name: 'Logs', description: 'Webhook events and delivery attempts inspection' },
      { name: 'Plans & Billing', description: 'Regional pricing plans and tenant quota inspection' },
      { name: 'Dead Letters', description: 'Dead-letter queue inspection, replay, and discard' },
      { name: 'Compute', description: 'Server-side C++/WASM compute demo' },
      { name: 'Dev', description: 'Development-only seed and echo sink endpoints (disabled in production)' },
      { name: 'Documentation', description: 'OpenAPI specification and Swagger UI' },
    ],
    paths: {
      '/api/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a new user, tenant, subscription, initial API key, and session',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password', 'fullName'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string', minLength: 8 },
                    fullName: { type: 'string' },
                    tenantName: { type: 'string' },
                    planCode: { type: 'string', default: 'free' },
                    locale: { type: 'string', enum: ['en_US', 'fa_IR', 'tr_TR'] },
                    timezone: { type: 'string' },
                    region: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '201': { description: 'User, tenant, initial API key, and session cookie created.' },
            '409': { description: 'Email already registered.' },
            '422': { description: 'Validation error.' },
          },
        },
      },
      '/api/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Authenticate with email/password and establish sp_session cookie',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['email', 'password'],
                  properties: {
                    email: { type: 'string', format: 'email' },
                    password: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Authenticated; Set-Cookie sp_session returned.' },
            '401': { description: 'Invalid credentials.' },
          },
        },
      },
      '/api/auth/logout': {
        post: {
          tags: ['Auth'],
          summary: 'Revoke current session and clear sp_session cookie',
          security: [{ SessionCookieAuth: [] }],
          responses: { '200': { description: 'Logged out.' } },
        },
      },
      '/api/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Inspect current session-authenticated user and tenant',
          security: [{ SessionCookieAuth: [] }],
          responses: {
            '200': { description: 'Current user and tenant details.' },
            '401': { description: 'Missing, invalid, or expired session cookie.' },
          },
        },
      },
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
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }, { SessionCookieAuth: [] }],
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
            {
              name: 'createdAt',
              in: 'query',
              required: false,
              description: 'Optional DATETIME(6) partition pruning hint for dead_letter_events.',
              schema: { type: 'string' },
            },
            {
              name: 'eventCreatedAt',
              in: 'query',
              required: false,
              description: 'Optional DATETIME(6) partition pruning hint for webhook_events.',
              schema: { type: 'string' },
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
      '/api/endpoints': {
        get: {
          tags: ['Endpoints'],
          summary: 'List tenant endpoints',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '200': { description: 'List of tenant endpoints.' } },
        },
        post: {
          tags: ['Endpoints'],
          summary: 'Create an endpoint (enforces max_endpoints & max_payload_bytes)',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object', required: ['name'] } } },
          },
          responses: { '201': { description: 'Created endpoint.' } },
        },
      },
      '/api/endpoints/{id}': {
        get: {
          tags: ['Endpoints'],
          summary: 'Get a single endpoint',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Endpoint details.' }, '404': { description: 'Not found.' } },
        },
        patch: {
          tags: ['Endpoints'],
          summary: 'Update an endpoint (enforces max_payload_bytes)',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Updated endpoint.' }, '404': { description: 'Not found.' } },
        },
        delete: {
          tags: ['Endpoints'],
          summary: 'Soft-delete an endpoint',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Deleted.' }, '404': { description: 'Not found.' } },
        },
      },
      '/api/destinations': {
        get: {
          tags: ['Destinations'],
          summary: 'List tenant destinations',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '200': { description: 'List of tenant destinations.' } },
        },
        post: {
          tags: ['Destinations'],
          summary: 'Create a destination (enforces max_destinations, max_payload_bytes, SSRF check)',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: { 'application/json': { schema: { type: 'object', required: ['name', 'url'] } } },
          },
          responses: { '201': { description: 'Created destination.' } },
        },
      },
      '/api/destinations/{id}': {
        get: {
          tags: ['Destinations'],
          summary: 'Get a single destination',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Destination details.' }, '404': { description: 'Not found.' } },
        },
        patch: {
          tags: ['Destinations'],
          summary: 'Update a destination (enforces max_payload_bytes & SSRF check)',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Updated destination.' }, '404': { description: 'Not found.' } },
        },
        delete: {
          tags: ['Destinations'],
          summary: 'Soft-delete a destination',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Deleted.' }, '404': { description: 'Not found.' } },
        },
      },
      '/api/subscriptions': {
        get: {
          tags: ['Subscriptions'],
          summary: 'List tenant subscriptions',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'endpointId', in: 'query', schema: { type: 'integer' } },
            { name: 'destinationId', in: 'query', schema: { type: 'integer' } },
          ],
          responses: { '200': { description: 'List of subscriptions.' } },
        },
        post: {
          tags: ['Subscriptions'],
          summary: 'Create a subscription',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '201': { description: 'Created subscription.' } },
        },
      },
      '/api/subscriptions/{id}': {
        get: {
          tags: ['Subscriptions'],
          summary: 'Get a single subscription',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Subscription details.' }, '404': { description: 'Not found.' } },
        },
        patch: {
          tags: ['Subscriptions'],
          summary: 'Update a subscription',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Updated subscription.' }, '404': { description: 'Not found.' } },
        },
        delete: {
          tags: ['Subscriptions'],
          summary: 'Delete a subscription',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Deleted.' }, '404': { description: 'Not found.' } },
        },
      },
      '/api/rules': {
        get: {
          tags: ['Rules'],
          summary: 'List tenant rules',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'kind', in: 'query', schema: { type: 'string', enum: ['filter', 'validation', 'transform'] } }],
          responses: { '200': { description: 'List of rules.' } },
        },
        post: {
          tags: ['Rules'],
          summary: 'Create a rule',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '201': { description: 'Created rule.' } },
        },
      },
      '/api/rules/{id}': {
        get: {
          tags: ['Rules'],
          summary: 'Get a single rule',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Rule details.' }, '404': { description: 'Not found.' } },
        },
        patch: {
          tags: ['Rules'],
          summary: 'Update a rule',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Updated rule.' }, '404': { description: 'Not found.' } },
        },
        delete: {
          tags: ['Rules'],
          summary: 'Delete a rule',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Deleted.' }, '404': { description: 'Not found.' } },
        },
      },
      '/api/events': {
        get: {
          tags: ['Logs'],
          summary: 'List tenant webhook events',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'endpointId', in: 'query', schema: { type: 'integer' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { '200': { description: 'Paginated webhook events.' } },
        },
      },
      '/api/delivery-attempts': {
        get: {
          tags: ['Logs'],
          summary: 'List tenant delivery attempts',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'eventId', in: 'query', schema: { type: 'string' } },
            { name: 'destinationId', in: 'query', schema: { type: 'integer' } },
            { name: 'status', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { '200': { description: 'Paginated delivery attempts.' } },
        },
      },
      '/api/dead-letters': {
        get: {
          tags: ['Dead Letters'],
          summary: 'List tenant dead-letter events',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'status', in: 'query', schema: { type: 'string', enum: ['pending', 'replayed', 'discarded'] } },
            { name: 'destinationId', in: 'query', schema: { type: 'integer' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } },
          ],
          responses: { '200': { description: 'Paginated dead-letter events.' } },
        },
      },
      '/api/dead-letters/{id}/discard': {
        post: {
          tags: ['Dead Letters'],
          summary: 'Discard a pending dead-lettered delivery',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }, { SessionCookieAuth: [] }],
          parameters: [
            {
              name: 'id',
              in: 'path',
              required: true,
              schema: { type: 'string', pattern: '^[0-9a-f]{32}$' },
            },
            {
              name: 'createdAt',
              in: 'query',
              required: false,
              description: 'Optional DATETIME(6) partition pruning hint for dead_letter_events.',
              schema: { type: 'string' },
            },
          ],
          responses: {
            '200': { description: 'Dead-letter discarded.' },
            '404': { description: 'Not found.' },
            '409': { description: 'Already resolved.' },
          },
        },
      },
      '/api/plans': {
        get: {
          tags: ['Plans & Billing'],
          summary: 'List active plans with regional/currency pricing for the tenant',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'region', in: 'query', required: false, schema: { type: 'string' }, description: 'Optional region override (e.g. US, IR, EU).' },
          ],
          responses: { '200': { description: 'Active plans with resolved regional pricing.' } },
        },
      },
      '/api/tenant/plan': {
        get: {
          tags: ['Plans & Billing'],
          summary: 'Inspect current tenant plan, regional pricing, localization, and effective quotas',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'region', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Tenant plan, localization, quotas, and usage.' } },
        },
        patch: {
          tags: ['Plans & Billing'],
          summary: 'Switch tenant plan (validates active endpoint/destination usage against target limits)',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    planCode: { type: 'string' },
                    planId: { type: 'integer' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Plan switched.' },
            '404': { description: 'Plan or tenant not found.' },
            '409': { description: 'Current usage exceeds target plan limits.' },
          },
        },
      },
      '/api/tenant/localization': {
        get: {
          tags: ['Plans & Billing'],
          summary: 'Get tenant locale, timezone, and supported locales (en_US, fa_IR, tr_TR)',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          parameters: [
            { name: 'locale', in: 'query', required: false, schema: { type: 'string', enum: ['en_US', 'fa_IR', 'tr_TR'] } },
            { name: 'timezone', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Tenant localization settings.' } },
        },
        patch: {
          tags: ['Plans & Billing'],
          summary: 'Update tenant locale and/or IANA timezone',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    locale: { type: 'string', enum: ['en_US', 'fa_IR', 'tr_TR'] },
                    timezone: { type: 'string', example: 'Asia/Tehran' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Updated tenant localization.' },
            '422': { description: 'Unsupported locale or invalid IANA timezone.' },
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
      '/api/dev/seed': {
        get: {
          tags: ['Dev'],
          summary: 'Seed demo tenant, API key, endpoint, destination, rule, and subscription (non-production only)',
          responses: {
            '200': { description: 'Demo tenant seeded.' },
            '404': { description: 'Disabled in production.' },
          },
        },
        post: {
          tags: ['Dev'],
          summary: 'Seed demo tenant, API key, endpoint, destination, rule, and subscription (non-production only)',
          responses: {
            '200': { description: 'Demo tenant seeded.' },
            '404': { description: 'Disabled in production.' },
          },
        },
      },
      '/api/dev/echo': {
        get: {
          tags: ['Dev'],
          summary: 'Echo service health check (non-production only)',
          responses: {
            '200': { description: 'Echo sink ready.' },
            '404': { description: 'Disabled in production.' },
          },
        },
        post: {
          tags: ['Dev'],
          summary: 'Local webhook echo sink (non-production only)',
          responses: {
            '200': { description: 'Echoed headers and payload.' },
            '404': { description: 'Disabled in production.' },
          },
        },
      },
      '/api/docs': {
        get: {
          tags: ['Documentation'],
          summary: 'Serve Swagger UI HTML page',
          responses: {
            '200': {
              description: 'HTML document hosting Swagger UI.',
              content: { 'text/html': { schema: { type: 'string' } } },
            },
          },
        },
      },
      '/api/docs/assets/{file}': {
        get: {
          tags: ['Documentation'],
          summary: 'Serve allowlisted offline swagger-ui-dist static assets',
          parameters: [
            {
              name: 'file',
              in: 'path',
              required: true,
              schema: {
                type: 'string',
                enum: [
                  'swagger-ui.css',
                  'swagger-ui-bundle.js',
                  'swagger-ui-standalone-preset.js',
                  'favicon-32x32.png',
                  'favicon-16x16.png',
                ],
              },
            },
          ],
          responses: {
            '200': { description: 'Static asset bytes.' },
            '404': { description: 'Asset not allowlisted.' },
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
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer' },
        ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'x-api-key' },
        SessionCookieAuth: { type: 'apiKey', in: 'cookie', name: 'sp_session' },
      },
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
