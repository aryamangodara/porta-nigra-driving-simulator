// What the service worker does with a request. Runs in the worker, see worker.js, and in the test.

/** Caches of this game begin with this: other pages of the same host have their own. */
export const NAME = 'porta-nigra-drive ';

/**
 * 'page': the page itself, 'file': a file of this release, null: none of our business.
 * scope: address of the folder of the game, files: { path: hash }
 */
export function decide({ method, mode, url }, scope, files) {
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
export const keep = (scope, path, hash) => new URL(`${path}?v=${hash}`, scope).href;
