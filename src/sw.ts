/// <reference lib="webworker" />

export {};

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST?: Array<{ url: string; revision: string | null }>;
};

const SHELL_CACHE = 'mstar-shell-v2';
const HTML_CACHE = 'mstar-html-v2';
const FONTS_CACHE = 'mstar-fonts-v2';
const ACTIVE_CACHES = new Set([SHELL_CACHE, HTML_CACHE, FONTS_CACHE]);

// vite-plugin-pwa injects the precache asset list here at build time.
// HTML is intentionally excluded from globPatterns so navigations stay network-first.
const injectedManifest = self.__WB_MANIFEST;
const precacheUrls: string[] = Array.isArray(injectedManifest)
  ? Array.from(
      new Set(
        injectedManifest
          .map((entry) => (typeof entry === 'string' ? entry : entry.url))
          .filter((url) => url && !url.endsWith('.html') && !url.endsWith('manifest.webmanifest')),
      ),
    )
  : [];

function isHtmlNavigation(request: Request, url: URL): boolean {
  if (request.mode === 'navigate') return true;
  if (url.origin !== self.location.origin) return false;
  if (url.pathname === '/' || url.pathname.endsWith('.html')) return true;
  const accept = request.headers.get('accept') || '';
  return accept.includes('text/html');
}

function isBypassPath(url: URL): boolean {
  if (url.origin !== self.location.origin) return false;
  if (url.searchParams.has('_ping')) return true;
  return (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ws') ||
    url.pathname === '/sw.js' ||
    url.pathname === '/dev-sw.js' ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  );
}

function isFontRequest(url: URL): boolean {
  return (
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com'
  );
}

function isCacheableStaticAsset(url: URL): boolean {
  if (url.origin !== self.location.origin) return false;
  if (isBypassPath(url)) return false;
  return (
    url.pathname.startsWith('/assets/') ||
    /\.(?:js|css|ico|png|jpg|jpeg|webp|svg|woff|woff2)$/i.test(url.pathname)
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shellCache = await caches.open(SHELL_CACHE);
      if (precacheUrls.length > 0) {
        await Promise.all(
          precacheUrls.map((url) =>
            shellCache.add(new Request(url, { cache: 'reload' })).catch(() => undefined),
          ),
        );
      }

      // Seed "/" into the HTML cache so offline launch works on the very first install,
      // while all subsequent navigations remain network-first.
      const htmlCache = await caches.open(HTML_CACHE);
      try {
        const res = await fetch(new Request('/', { cache: 'no-store' }));
        if (res.ok) {
          await htmlCache.put('/', res.clone());
        }
      } catch {
        // Ignore when installing without connectivity.
      }

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => !ACTIVE_CACHES.has(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Never intercept non-GET requests (including HEAD connectivity pings).
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Always bypass API, WebSocket, manifest, SW scripts, and Vite dev modules.
  if (isBypassPath(url)) return;

  // 1. Network-first for HTML / navigations so new deployments arrive immediately.
  if (isHtmlNavigation(request, url)) {
    event.respondWith(
      (async () => {
        const htmlCache = await caches.open(HTML_CACHE);
        try {
          const networkResponse = await fetch(request, { cache: 'no-store' });
          if (networkResponse && networkResponse.ok) {
            await htmlCache.put('/', networkResponse.clone());
          }
          return networkResponse;
        } catch {
          const cachedExact = await htmlCache.match(request);
          if (cachedExact) return cachedExact;
          const cachedRoot = await htmlCache.match('/');
          if (cachedRoot) return cachedRoot;
          throw new Error('Network unavailable and no cached HTML available.');
        }
      })(),
    );
    return;
  }

  // 2. Cache-first for Google Fonts.
  if (isFontRequest(url)) {
    event.respondWith(
      (async () => {
        const fontCache = await caches.open(FONTS_CACHE);
        const cached = await fontCache.match(request);
        if (cached) return cached;
        const networkResponse = await fetch(request);
        if (networkResponse && (networkResponse.ok || networkResponse.type === 'opaque')) {
          await fontCache.put(request, networkResponse.clone());
        }
        return networkResponse;
      })(),
    );
    return;
  }

  // 3. Cache-first for hashed static app shell assets.
  if (isCacheableStaticAsset(url)) {
    event.respondWith(
      (async () => {
        const shellCache = await caches.open(SHELL_CACHE);
        const cached = await shellCache.match(request);
        if (cached) return cached;
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
          await shellCache.put(request, networkResponse.clone());
        }
        return networkResponse;
      })(),
    );
  }
});
