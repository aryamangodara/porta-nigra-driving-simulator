// The service worker: keeps all files of one release, so that the game opens without a connection.
// vite.config.js puts RELEASE = { name, files: { path: hash } } and rules.js in front of it and writes dist/sw.js.
/* global RELEASE, NAME, decide, keep */
const { files } = RELEASE,
  CACHE = NAME + RELEASE.name,
  scope = self.registration.scope,
  kept = async (path) => (await caches.open(CACHE)).match(keep(scope, path, files[path])),
  PATIENCE = 2000; // ms for the page from the network, when there is one in the cache

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
/** One file, from an older release if it has not changed. Anything but the expected content is refused. */
async function collect(cache, path) {
  const key = keep(scope, path, files[path]),
    old = await caches.match(key);
  if (old) return cache.put(key, old);
  // asked for as the page does it, so that the browser has most of it already
  const at = path === 'index.html' ? scope : path.startsWith('data/') ? key : new URL(path, scope),
    r = await fetch(at, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  const sum = hex(await crypto.subtle.digest('SHA-256', await r.clone().arrayBuffer()));
  if (!sum.startsWith(files[path])) throw new Error(`${path} belongs to another release`);
  return cache.put(key, r);
}
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        await Promise.all(Object.keys(files).map((path) => collect(cache, path)));
      } catch (error) {
        await caches.delete(CACHE); // all or nothing; the browser tries again at the next visit
        throw error;
      }
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith(NAME) && name !== CACHE) await caches.delete(name);
    })(),
  ),
);
/** The newest page, or the one that was kept if the network takes too long or is not there. */
async function page(request) {
  // not from the browser's own cache, which may be ten minutes old
  const fresh = fetch(request.url, { cache: 'no-cache' }),
    own = await kept('index.html').catch(() => null);
  if (!own) return fresh;
  const late = new Promise((done) => setTimeout(done, PATIENCE, own));
  return Promise.race([fresh.then((r) => (r.ok ? r : own)).catch(() => own), late]);
}
async function file(request) {
  const path = new URL(request.url).pathname.slice(new URL(scope).pathname.length);
  return (await kept(path).catch(() => null)) ?? fetch(request);
}
self.addEventListener('fetch', (e) => {
  const what = decide(e.request, scope, files);
  if (what === 'page') e.respondWith(page(e.request));
  if (what === 'file') e.respondWith(file(e.request));
});
// { has: path } asks whether a file belongs to this release, 'update' makes this release the current one
self.addEventListener('message', (e) => {
  if (e.data === 'update') self.skipWaiting();
  else if (e.data?.has) e.ports[0]?.postMessage(Object.hasOwn(files, e.data.has));
});
