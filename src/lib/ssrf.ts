import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata.goog',
]);

export type SafeResolvedDestination = {
  url: URL;
  hostname: string;
  pinnedAddress: string;
  family: 4 | 6;
};

export type SafeFetchResponse = {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
};

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8 ("this" network)
  if (a === 10) return true; // 10.0.0.0/8 (RFC198)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24 (IETF protocol)
  if (a === 192 && b === 0 && parts[2] === 2) return true; // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 (benchmarking)
  if (a === 198 && b === 51 && parts[2] === 100) return true; // 198.51.100.0/24 (TEST-NET-2)
  if (a === 203 && b === 0 && parts[2] === 113) return true; // 203.0.113.0/24 (TEST-NET-3)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function extractMappedIpv4(ip: string): string | null {
  const lower = ip.toLowerCase();
  if (!lower.startsWith('::ffff:')) return null;
  const tail = lower.slice('::ffff:'.length);
  if (net.isIPv4(tail)) return tail;

  const hexParts = tail.split(':');
  if (hexParts.length === 2) {
    const hi = Number.parseInt(hexParts[0], 16);
    const lo = Number.parseInt(hexParts[1], 16);
    if (Number.isFinite(hi) && Number.isFinite(lo)) {
      return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    }
  }
  return null;
}

export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.split('%')[0].trim().toLowerCase();
  const version = net.isIP(ip);
  if (version === 4) {
    return isPrivateOrReservedIpv4(ip);
  }
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    const mapped = extractMappedIpv4(ip);
    if (mapped) return isPrivateOrReservedIpv4(mapped);

    const firstHextet = Number.parseInt(ip.split(':')[0] || '0', 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 (unique local)
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 (link-local)
    if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 (multicast)
    return false;
  }
  return true;
}

/**
 * Validates that a destination URL uses HTTP(S) and resolves strictly to safe
 * public IP addresses. Returns a pinned IP address so outbound connections can
 * bind directly to the verified IP (mitigating DNS rebinding TOCTOU).
 */
export async function resolveSafeDestinationUrl(rawUrl: string): Promise<SafeResolvedDestination> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid destination URL');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported destination protocol: ${parsed.protocol}`);
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname) {
    throw new Error('Destination URL missing hostname');
  }

  // In non-production, allow local delivery strictly to the dev echo sink.
  if (
    process.env.NODE_ENV !== 'production' &&
    parsed.pathname === '/api/dev/echo' &&
    (hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1')
  ) {
    const pinnedAddress = hostname === '::1' ? '::1' : '127.0.0.1';
    const family: 4 | 6 = hostname === '::1' ? 6 : 4;
    return { url: parsed, hostname, pinnedAddress, family };
  }

  if (
    BLOCKED_HOSTNAMES.has(hostname) ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error(`Blocked destination host: ${hostname}`);
  }

  const ipVersion = net.isIP(hostname);
  if (ipVersion !== 0) {
    if (isBlockedIp(hostname)) {
      throw new Error(`Blocked destination IP: ${hostname}`);
    }
    return { url: parsed, hostname, pinnedAddress: hostname, family: ipVersion as 4 | 6 };
  }

  const records = await lookup(hostname, { all: true });
  if (records.length === 0) {
    throw new Error(`Destination host did not resolve: ${hostname}`);
  }
  for (const record of records) {
    if (isBlockedIp(record.address)) {
      throw new Error(`Destination host resolved to blocked IP: ${record.address}`);
    }
  }

  const first = records[0];
  return {
    url: parsed,
    hostname,
    pinnedAddress: first.address,
    family: first.family === 6 ? 6 : 4,
  };
}

/**
 * Validates that a destination URL uses HTTP(S) and does not resolve to a
 * loopback, private, link-local, or reserved IP address (SSRF guard).
 */
export async function assertSafeDestinationUrl(rawUrl: string): Promise<void> {
  await resolveSafeDestinationUrl(rawUrl);
}

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function sendPinnedRequest(
  target: SafeResolvedDestination,
  method: string,
  headers: Record<string, string>,
  body: Buffer | undefined,
  timeoutMs: number,
): Promise<SafeFetchResponse> {
  return new Promise<SafeFetchResponse>((resolve, reject) => {
    const transport = target.url.protocol === 'https:' ? https : http;
    const port = target.url.port
      ? Number(target.url.port)
      : target.url.protocol === 'https:'
        ? 443
        : 80;

    const req = transport.request(
      {
        protocol: target.url.protocol,
        hostname: target.hostname,
        servername: net.isIP(target.hostname) === 0 ? target.hostname : undefined,
        port,
        path: `${target.url.pathname}${target.url.search}`,
        method,
        headers: {
          ...headers,
          host: target.url.host,
        },
        // Pin DNS resolution to the pre-validated IP to prevent DNS rebinding TOCTOU.
        lookup: (_hostname, _opts, cb) => {
          cb(null, target.pinnedAddress, target.family);
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on('end', () => {
          const responseHeaders: Record<string, string> = {};
          for (const [key, value] of Object.entries(res.headers)) {
            if (value === undefined) continue;
            responseHeaders[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : value;
          }
          resolve({
            status: res.statusCode ?? 0,
            headers: responseHeaders,
            body: Buffer.concat(chunks),
          });
        });
        res.on('error', reject);
      },
    );

    const timer = setTimeout(() => {
      const abortErr = new Error('Request timed out');
      abortErr.name = 'AbortError';
      req.destroy(abortErr);
    }, timeoutMs);

    req.on('close', () => clearTimeout(timer));
    req.on('error', reject);

    if (body && body.length > 0 && method !== 'GET' && method !== 'HEAD') {
      req.write(body);
    }
    req.end();
  });
}

/**
 * Executes an HTTP(S) request with pinned DNS resolution and manual per-hop
 * redirect validation so redirects cannot bypass SSRF guards.
 */
export async function safePinnedFetch(
  rawUrl: string,
  options: {
    method: string;
    headers: Record<string, string>;
    body?: Buffer;
    timeoutMs: number;
    maxRedirects?: number;
  },
): Promise<SafeFetchResponse> {
  const maxRedirects = options.maxRedirects ?? 3;
  let currentUrl = rawUrl;
  let currentMethod = options.method.toUpperCase();
  const currentHeaders = { ...options.headers };
  let currentBody = options.body;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    const resolved = await resolveSafeDestinationUrl(currentUrl);
    const response = await sendPinnedRequest(
      resolved,
      currentMethod,
      currentHeaders,
      currentBody,
      options.timeoutMs,
    );

    if (!REDIRECT_STATUS_CODES.has(response.status)) {
      return response;
    }

    const location = response.headers.location;
    if (!location) {
      return response;
    }

    if (hop === maxRedirects) {
      throw new Error(`Exceeded maximum redirect count (${maxRedirects})`);
    }

    const nextUrl = new URL(location, resolved.url);
    if (nextUrl.origin !== resolved.url.origin) {
      // Do not leak sensitive authorization/cookie headers across origins on redirect.
      delete currentHeaders.authorization;
      delete currentHeaders.cookie;
      delete currentHeaders['x-api-key'];
    }

    if (response.status === 303 && currentMethod !== 'GET' && currentMethod !== 'HEAD') {
      currentMethod = 'GET';
      currentBody = undefined;
      delete currentHeaders['content-length'];
      delete currentHeaders['content-type'];
    }

    currentUrl = nextUrl.toString();
  }

  throw new Error(`Exceeded maximum redirect count (${maxRedirects})`);
}
