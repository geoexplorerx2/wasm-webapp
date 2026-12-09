import { readFile } from 'node:fs/promises';
import path from 'node:path';

const ALLOWED_ASSETS: Record<string, string> = {
  'swagger-ui.css': 'text/css; charset=utf-8',
  'swagger-ui-bundle.js': 'application/javascript; charset=utf-8',
  'swagger-ui-standalone-preset.js': 'application/javascript; charset=utf-8',
  'favicon-32x32.png': 'image/png',
  'favicon-16x16.png': 'image/png',
};

/**
 * GET /api/docs/assets/:file
 * Serves allowlisted static assets from swagger-ui-dist for offline/on-prem Swagger UI.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ file: string }> },
): Promise<Response> {
  const { file } = await context.params;
  const contentType = ALLOWED_ASSETS[file];
  if (!contentType) {
    return Response.json({ error: 'NOT_FOUND', message: 'Asset not found' }, { status: 404 });
  }

  const assetPath = path.join(process.cwd(), 'node_modules', 'swagger-ui-dist', file);
  let body: Buffer;
  try {
    body = await readFile(assetPath);
  } catch (err) {
    return Response.json(
      {
        error: 'SWAGGER_ASSETS_MISSING',
        message: 'swagger-ui-dist assets not found — run `npm install`',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 },
    );
  }

  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
