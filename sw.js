'use strict';
const scope = self.registration.scope;
const icon = new URL('./cat.png', scope).href;
const index = new URL('./index.html', scope).href;
const manifest = new URL('./manifest.webmanifest', scope).href;
const prefix = 'neko-beads:' + scope + ':';
const version = '93f988e458b0284b';
const cacheName = prefix + version;

// Only the game, its manifest and icon belong in the offline cache. Preserve the last
// working copy if deployment is incomplete or a host returns an error page.
self.addEventListener('install', event => event.waitUntil((async () => {
  const get = url => fetch(url, {cache:'no-store', redirect:'error'});
  const [game, image] = await Promise.all([get(scope), get(icon)]);
  if (!game.ok || !game.headers.get('content-type')?.includes('text/html') ||
      !(await game.clone().text()).includes('<!-- neko-shell:' + version + ' -->') ||
      !image.ok || !image.headers.get('content-type')?.includes('image/png')) {
    throw Error('Game files unavailable');
  }
  const cache = await caches.open(cacheName);
  await Promise.all([cache.put(scope, game), cache.put(icon, image)]);
  try {
    const meta = await get(manifest);
    if (meta.ok && (await meta.clone().json()).start_url === './') await cache.put(manifest, meta);
  } catch (_) { /* The game can work offline without the optional manifest. */ }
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
  const key = path === scope || path === index ? scope : [icon,manifest].includes(path) ? path : null;
  if (!key) return;
  event.respondWith(caches.match(key, {cacheName}).catch(() => null)
    .then(response => response || fetch(event.request)));
});
