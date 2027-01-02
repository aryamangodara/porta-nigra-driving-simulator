// Keeps the game for the next visit, and says when a newer version is ready. Only in the built game, see main.js.

/**
 * ready(update): a new version is waiting; update() changes to it and loads the page again. The browser looks for one at
 * every visit, but Chrome puts that off while a game is drawn: it may be there only after a minute, or the next time.
 */
export async function keepForLater(ready) {
  const box = navigator.serviceWorker;
  if (!box) return () => {};
  try {
    const script = new URL(import.meta.url).pathname.split('/').slice(-2).join('/'), // assets/index-….js
      reg = await box.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' }),
      waits = async () => {
        const next = reg.waiting;
        if (!next || !reg.active) return;
        // the network was fast enough and this page is the new version already: nothing to ask
        if (await belongs(next, script)) return next.postMessage('update');
        ready(() => {
          next.addEventListener('statechange', () => next.state === 'activated' && location.reload());
          next.postMessage('update');
        });
      };
    waits();
    reg.addEventListener('updatefound', () => {
      const next = reg.installing;
      next?.addEventListener('statechange', () => next.state === 'installed' && waits());
    });
    return () => reg.update().catch(() => {}); // without a connection there is nothing new
  } catch {
    return () => {}; // private window, no room left: the game runs as it does without
  }
}
const belongs = (worker, script) =>
  new Promise((done) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = (e) => done(e.data);
    setTimeout(done, 3000, false);
    worker.postMessage({ has: script }, [port2]);
  });
