function prodBlocked(): Response | null {
  if (process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'NOT_FOUND', message: 'Not found' }, { status: 404 });
  }
  return null;
}

export async function POST(request: Request): Promise<Response> {
  const blocked = prodBlocked();
  if (blocked) return blocked;

  const rawBody = await request.text();
  let body: unknown = rawBody;
  try {
    body = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    // Keep raw text for non-JSON payloads.
  }

  const headers: Record<string, string> = {};
  request.headers.forEach((v, k) => {
    headers[k] = v;
  });

  // eslint-disable-next-line no-console
  console.log('[dev/echo] received webhook', {
    method: request.method,
    eventType: headers['x-event-type'] ?? null,
    bodyBytes: rawBody.length,
  });

  return Response.json(
    {
      ok: true,
      receivedAt: new Date().toISOString(),
      method: request.method,
      headers,
      body,
    },
    { status: 200 },
  );
}

export async function GET(): Promise<Response> {
  const blocked = prodBlocked();
  if (blocked) return blocked;
  return Response.json({ ok: true, service: 'dev-echo' }, { status: 200 });
}
