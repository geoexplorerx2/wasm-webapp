import { getApp } from '../../../src/bootstrap';
import { handleApiError } from '../../../src/presentation/api-helpers';

/**
 * GET /api/compute
 * Diagnostics endpoint reusing the shared ComputeAdapter singleton from
 * src/bootstrap.ts (avoiding duplicate server-wasm/compute.wasm instantiation).
 */
export async function GET(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const op = searchParams.get('op') ?? 'add';

  try {
    const app = await getApp();

    if (op === 'fib') {
      const n = Number(searchParams.get('n') ?? '0');
      const result = app.compute.fibonacci(n);
      return Response.json({ op, n, result, backend: app.compute.name });
    }

    const a = Number(searchParams.get('a') ?? '0');
    const b = Number(searchParams.get('b') ?? '0');
    const scale = Number(searchParams.get('scale') ?? '1');
    const result = app.compute.addScaled(a, b, scale);
    return Response.json({ op, a, b, scale, result, backend: app.compute.name });
  } catch (err) {
    return handleApiError(err);
  }
}
