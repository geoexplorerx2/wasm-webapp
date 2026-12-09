import { buildOpenApiSpec } from '../../../src/presentation/openapi';

/**
 * GET /api/openapi.json
 * Serves the OpenAPI 3.0.3 specification for all smart_platform HTTP routes.
 */
export async function GET(): Promise<Response> {
  return Response.json(buildOpenApiSpec(), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
