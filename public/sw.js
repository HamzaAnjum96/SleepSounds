/* starlight — service worker.
 *
 * Full offline: the install step precaches the entire app — the shell, the
 * content-hashed JS/CSS (injected at build time), the self-hosted fonts and
 * icons, the audio worklets, the manifest and icons — so once installed the
 * app needs no network for anything. Generated audio and saved mixes were
 * always local; with fonts/icons/worklets bundled too, nothing reaches out.
 *
 * Strategy:
 *  - navigations: network-first (to pick up new deploys) with the cached
 *    shell as the offline fallback
 *  - everything else same-origin: cache-first (it's all precached or
 *    content-hashed and immutable), falling back to network + cache
 *
 * The cache name carries a build id (injected), so every deploy installs a
 * fresh cache and the old one is cleared on activate.
 */

const CACHE = 'starlight-__CACHE_VERSION__';
// App version baked in at build (injected). The page compares this against its
// own version to tell a real pending update from a normal online open.
const VERSION = '__APP_VERSION__';

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0] && event.ports[0].postMessage(VERSION);
  }
});

// Inject the same URLs that were fingerprinted at build time.
const PRECACHE = [
  './download/',
  /*__INJECT_ASSETS__*/
];

// A same-origin module or font can carry an Origin header on reload that
// was absent in addAll. A server sending Vary: Origin would make it miss
// the offline cache. Only these build assets have invariant bytes.
const STATIC_ASSETS = new Set(PRECACHE
  .filter(path => /^\.\/(assets|fonts|worklets)\//.test(path))
  .map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', (event) => {
  // Atomic precache: addAll rejects if ANY file fails, so a flaky network can't
  // leave a half-filled cache. If it fails, this worker never activates and the
  // previous (working) version keeps serving — the app is never left broken.
  // `cache: 'reload'` bypasses the HTTP cache, so a new build always precaches
  // fresh bytes — without it, stable-named files edited in place (fonts-v4.css,
  // the icon font, worklets) could be re-cached from a stale HTTP cache.
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => (k.startsWith('starlight-') || k.startsWith('drift-away-')) && k !== CACHE).map((k) => caches.delete(k))),
      ),
      self.registration.navigationPreload
        ? self.registration.navigationPreload.enable()
        : Promise.resolve(),
    ]).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Only an explicit download may request an APK. Never store an installer
  // in Cache Storage or return the offline player in place of a binary.
  if (url.pathname.endsWith('.apk')) return;

  // Navigations: network-first (via the preloaded response when started),
  // falling back to the cache offline. Only the app itself refreshes the cached
  // shell; any other page (privacy.html) is filed under its own path. Filing
  // every page under './' meant that reading the privacy page last turned the
  // next offline launch into the privacy page. Error responses are never kept.
  if (req.mode === 'navigate') {
    const scopePath = new URL(self.registration.scope).pathname;
    const isShell = url.origin === location.origin &&
      (url.pathname === scopePath || url.pathname === `${scopePath}index.html`);
    const key = isShell ? './' : url.origin + url.pathname;
    event.respondWith(
      (async () => {
        try {
          const res = (await event.preloadResponse) || (await fetch(req));
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(key, copy));
          }
          return res;
        } catch {
          return (await caches.match(key)) || (await caches.match('./')) || Response.error();
        }
      })(),
    );
    return;
  }

  // Same-origin assets: cache-first, then network (and cache what we fetch).
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(req, { cacheName: CACHE, ignoreVary: STATIC_ASSETS.has(url.href) }).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }).catch(() => hit),
      ),
    );
  }
});
