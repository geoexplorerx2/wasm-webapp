import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const ALLOWED_ASSETS: Record<string, string> = {
  'swagger-ui.css': 'text/css; charset=utf-8',
  'swagger-ui-bundle.js': 'application/javascript; charset=utf-8',
  'swagger-ui-standalone-preset.js': 'application/javascript; charset=utf-8',
  'favicon-32x32.png': 'image/png',
  'favicon-16x16.png': 'image/png',
};

const require = createRequire(import.meta.url);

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

  const distDir = path.dirname(require.resolve('swagger-ui-dist/package.json'));
  const body = await readFile(path.join(distDir, file));

  return new Response(new Uint8Array(body), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
