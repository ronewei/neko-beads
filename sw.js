'use strict';
const scope = self.registration.scope;
const icon = new URL('./cat.png', scope).href;
const index = new URL('./index.html', scope).href;
const legacy = new URL('./science.html', scope).href;
const manifest = new URL('./manifest.webmanifest', scope).href;
const prefix = 'neko-beads:' + scope + ':';
const version = '4ac71a0a071962f9';
const cacheName = prefix + version;

// Both the game and the offline redirect must belong to this release.
// Leave the previous worker and its caches alone until installation succeeds.
self.addEventListener('install', event => event.waitUntil((async () => {
  const get = url => fetch(url, {cache:'no-store', redirect:'error'});
  const page = async url => {
    const res = await get(url + '?v=' + version);
    if (!res.ok || !res.headers.get('content-type')?.includes('text/html') ||
        !(await res.clone().text()).includes('<!-- neko-shell:' + version + ' -->')) {
      throw Error('Incomplete game update');
    }
    return res;
  };
  const [game, redirect, image] = await Promise.all([page(scope), page(legacy), get(icon)]);
  if (!image.ok || !image.headers.get('content-type')?.includes('image/png')) {
    throw Error('Game files unavailable');
  }
  const cache = await caches.open(cacheName);
  // Cache the main page last. Its presence signals a complete playable bundle.
  try {
    await cache.put(icon, image);
    await cache.put(legacy, redirect);
    try {
      const meta = await get(manifest);
      if (meta.ok && (await meta.clone().json()).start_url === './') await cache.put(manifest, meta);
    } catch (_) { /* The game can work offline without the optional manifest. */ }
    await cache.put(scope, game);
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName)
    .map(k => caches.delete(k)));
})()));

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const path = url.origin + url.pathname;
  const key = path === scope || path === index ? scope : [icon,manifest,legacy].includes(path) ? path : null;
  if (!key) return;
  event.respondWith(caches.match(key, {cacheName}).catch(() => null)
    .then(response => response || fetch(event.request)));
});
