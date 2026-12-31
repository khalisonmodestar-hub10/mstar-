export const PING_INTERVAL_MS = 15_000;
export const PING_TIMEOUT_MS = 5_000;

export function buildOriginPingUrl(origin: string, timestamp: number = Date.now()): string {
  const base = origin.endsWith('/') ? origin : `${origin}/`;
  return `${base}?_ping=${timestamp}`;
}

export function isPingResponseReachable(response: { status: number }): boolean {
  // Any HTTP 2xx–4xx response proves the app origin is reachable over the internet
  // (including 405 from hosts that reject HEAD on static routes).
  return response.status >= 200 && response.status < 500;
}

export type FetchLike = (
  input: string,
  init?: RequestInit,
) => Promise<{ status: number }>;

export interface PingOriginOptions {
  origin: string;
  timeoutMs?: number;
  now?: number;
}

/**
 * Checks real connectivity to the app origin using a HEAD request.
 * Never relies solely on navigator.onLine.
 */
export async function pingAppOrigin(
  fetchImpl: FetchLike,
  { origin, timeoutMs = PING_TIMEOUT_MS, now = Date.now() }: PingOriginOptions,
): Promise<boolean> {
  const url = buildOriginPingUrl(origin, now);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: controller.signal,
    });
    return isPingResponseReachable(response);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
