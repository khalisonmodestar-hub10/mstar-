import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PING_INTERVAL_MS,
  buildOriginPingUrl,
  isPingResponseReachable,
  pingAppOrigin,
} from './networkStatus';

test('uses a 15 second ping interval', () => {
  assert.equal(PING_INTERVAL_MS, 15_000);
});

test('builds cache-busted origin ping URL cleanly', () => {
  assert.equal(
    buildOriginPingUrl('https://mstar.app', 12345),
    'https://mstar.app/?_ping=12345',
  );
  assert.equal(
    buildOriginPingUrl('https://mstar.app/', 67890),
    'https://mstar.app/?_ping=67890',
  );
});

test('treats HTTP 2xx-4xx as reachable and 0/5xx as unreachable', () => {
  assert.equal(isPingResponseReachable({ status: 200 }), true);
  assert.equal(isPingResponseReachable({ status: 204 }), true);
  assert.equal(isPingResponseReachable({ status: 304 }), true);
  assert.equal(isPingResponseReachable({ status: 405 }), true);
  assert.equal(isPingResponseReachable({ status: 0 }), false);
  assert.equal(isPingResponseReachable({ status: 500 }), false);
  assert.equal(isPingResponseReachable({ status: 503 }), false);
});

test('pingAppOrigin sends HEAD with cache no-store and returns true on 200', async () => {
  let seenUrl = '';
  let seenInit: RequestInit | undefined;

  const ok = await pingAppOrigin(
    async (url, init) => {
      seenUrl = url;
      seenInit = init;
      return { status: 200 };
    },
    { origin: 'https://mstar.app', now: 999 },
  );

  assert.equal(ok, true);
  assert.equal(seenUrl, 'https://mstar.app/?_ping=999');
  assert.equal(seenInit?.method, 'HEAD');
  assert.equal(seenInit?.cache, 'no-store');
});

test('pingAppOrigin returns false when fetch rejects or times out', async () => {
  const networkFailed = await pingAppOrigin(
    async () => {
      throw new TypeError('Failed to fetch');
    },
    { origin: 'https://mstar.app', timeoutMs: 200 },
  );
  assert.equal(networkFailed, false);

  const timedOut = await pingAppOrigin(
    async (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
      }),
    { origin: 'https://mstar.app', timeoutMs: 25 },
  );
  assert.equal(timedOut, false);
});

test('pingAppOrigin returns false on 503 and true on 405', async () => {
  assert.equal(
    await pingAppOrigin(async () => ({ status: 503 }), { origin: 'https://mstar.app' }),
    false,
  );
  assert.equal(
    await pingAppOrigin(async () => ({ status: 405 }), { origin: 'https://mstar.app' }),
    true,
  );
});
