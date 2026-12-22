import { buildSessionCookie } from '../../../../src/application/services/session-auth';
import { getApp } from '../../../../src/bootstrap';
import { assertSameOriginForCookieAuth, handleApiError } from '../../../../src/presentation/api-helpers';

export async function POST(request: Request): Promise<Response> {
  try {
    assertSameOriginForCookieAuth(request);
    const app = await getApp();
    await app.services.sessionAuth.revokeSession(request.headers);
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': buildSessionCookie('', 0),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
