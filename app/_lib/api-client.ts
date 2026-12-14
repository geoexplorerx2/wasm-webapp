export class ApiClientError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export type RequestOpts = {
  apiKey: string;
  locale: string;
  timezone: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
};

export async function apiRequest<T>(path: string, opts: RequestOpts): Promise<T> {
  const url = new URL(path, window.location.origin);
  url.searchParams.set('locale', opts.locale);
  url.searchParams.set('timezone', opts.timezone);
  if (opts.query) {
    for (const [k, v] of Object.entries(opts.query)) {
      if (v !== undefined && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }

  const headers: Record<string, string> = {
    'Accept-Language': opts.locale.replace('_', '-'),
  };
  if (opts.apiKey.trim()) {
    headers.Authorization = `Bearer ${opts.apiKey.trim()}`;
  }
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url.toString(), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : 'INTERNAL';
    const message = typeof data.message === 'string' ? data.message : res.statusText;
    throw new ApiClientError(res.status, code, message);
  }
  return data as T;
}
