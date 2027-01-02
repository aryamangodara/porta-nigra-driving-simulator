const RELEASE = {"name":"1.28.0 33a6ebf5","files":{"loading.webp":"781679fad97ea7eb","manifest.webmanifest":"76ff1f27a9d77cb3","data/map.json":"b3e915eb5c038a6c","data/people.bin":"492f5bf4191b64cc","data/terrain.bin":"98272bcb6eeacd12","assets/index-DIwXRIC5.js":"f24c87cbde6cec00","assets/index-BtYJDCt6.css":"c9345d14837aada9","index.html":"864d5325511a9b91"}};
// What the service worker does with a request. Runs in the worker, see worker.js, and in the test.

/** Caches of this game begin with this: other pages of the same host have their own. */
const NAME = 'porta-nigra-drive ';

/**
 * 'page': the page itself, 'file': a file of this release, null: none of our business.
 * scope: address of the folder of the game, files: { path: hash }
 */
function decide({ method, mode, url }, scope, files) {
  const at = new URL(url),
    home = new URL(scope);
  if (method !== 'GET' || at.origin !== home.origin || !at.pathname.startsWith(home.pathname)) return null;
  const path = at.pathname.slice(home.pathname.length);
  if (mode === 'navigate') return path === '' || path === 'index.html' ? 'page' : null;
  if (!Object.hasOwn(files, path) || path === 'index.html') return null;
  // the map of another release does not fit to the script of this one: the script says which one it wants
  const wanted = at.searchParams.get('v');
  return !wanted || wanted === files[path] ? 'file' : null;
}
/** Under which address a file is kept: the same content is never loaded twice, not even for a new version. */
const keep = (scope, path, hash) => new URL(`${path}?v=${hash}`, scope).href;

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
