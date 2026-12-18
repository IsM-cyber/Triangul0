/**
 * Pure origin-matching helpers shared by Express CORS middleware (for room/health
 * endpoints) and the WebSocket upgrade handler when the frontend runs on Vercel
 * and the persistent room server runs on Render.
 */

export function parseAllowedOrigins(raw: string | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
}

function normalizeOrigin(origin: string): string | null {
  try {
    const parsed = new URL(origin);
    return `${parsed.protocol}//${parsed.host}`.toLowerCase();
  } catch {
    return null;
  }
}

export function isOriginAllowed(origin: string | undefined, allowedList: string[]): boolean {
  if (allowedList.length === 0) return true;
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(normalized);
  } catch {
    return false;
  }

  for (const pattern of allowedList) {
    if (pattern === '*') return true;
    if (pattern === normalized) return true;

    // Support wildcard subdomains such as https://*.vercel.app
    const wildcardIdx = pattern.indexOf('://*.');
    if (wildcardIdx !== -1) {
      const proto = pattern.slice(0, wildcardIdx + 1); // includes ':'
      const suffix = pattern.slice(wildcardIdx + 4); // starts with '.'
      if (
        parsedOrigin.protocol.toLowerCase() === proto &&
        parsedOrigin.host.toLowerCase().endsWith(suffix) &&
        parsedOrigin.host.length > suffix.length
      ) {
        return true;
      }
    }
  }

  return false;
}

export function resolveCorsOriginHeader(
  origin: string | undefined,
  allowedList: string[],
): string | null {
  if (allowedList.length === 0) {
    return '*';
  }
  if (!origin) {
    return null;
  }
  return isOriginAllowed(origin, allowedList) ? origin : null;
}
