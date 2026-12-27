// Speed test: plays the built game in Chrome and fails when it is too slow, too heavy or freezes.
//   npm run perf
//   npm run perf -- --anyway   also when another program keeps the graphics chip busy (a harder test)
//   npm run perf -- --only=crowd  just the drives with this word in their name
// It needs a real graphics chip, so it runs on your own computer and not on GitHub.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preview } from 'vite';
import { measure } from './page.js';
import { route } from './route.js';
const L = JSON.parse(readFileSync(new URL('./limits.json', import.meta.url))),
  chrome = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Google Chrome not found. Set CHROME to its path.');

// anything else that keeps the graphics chip busy would make every number wrong
async function chipLoad() {
  if (process.platform !== 'darwin') return 0;
  const load = [];
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 700));
    const text = execFileSync('ioreg', ['-r', '-c', 'IOAccelerator', '-d1'], { encoding: 'utf8' });
    load.push(+(text.match(/"Device Utilization %"=(\d+)/)?.[1] ?? 0));
  }
  return load.sort((a, b) => a - b)[1];
}
const BUSY = 40,
  before = await chipLoad();
const only =
    process.argv
      .find((a) => a.startsWith('--only='))
      ?.slice(7)
      .toLowerCase() ?? '',
  anyway = process.argv.includes('--anyway');
if (before > BUSY && !anyway) {
  console.error(
    `The graphics chip is already ${before} % busy. Close other tabs with the game and try again, or add -- --anyway.`,
  );
  process.exit(2);
}

await preview({ preview: { port: 5290 }, logLevel: 'error' });
const profile = mkdtempSync(join(tmpdir(), 'porta-perf-')),
  size = '1512,860',
  browser = spawn(
    chrome,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      `--window-size=${size}`,
      '--force-device-scale-factor=2',
      '--no-first-run',
      '--mute-audio',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
const limit = setTimeout(() => finish(1, 'The speed test took too long and was stopped.'), 420e3);
let done = false;
async function finish(code, message) {
  if (done) return;
  done = true;
  clearTimeout(limit);
  if (message) console.error(message);
  const gone = browser.exitCode !== null || browser.signalCode ? null : new Promise((r) => browser.once('exit', r));
  browser.kill();
  await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  process.exit(code);
}

try {
  // ---- a few lines of the Chrome DevTools protocol instead of another dependency
  const root = await new Promise((ok, no) => {
    let text = '';
    browser.stderr.on('data', (d) => {
      text += d;
      const m = text.match(/ws:\/\/[^\s]+/);
      if (m) ok(m[0]);
    });
    browser.once('exit', () => no(new Error(`Chrome did not start:\n${text}`)));
  });
  const pages = await (await fetch(`http://${new URL(root).host}/json`)).json(),
    ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl),
    open = new Map(),
    errors = [];
  let began = Date.now();
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) open.get(m.id)?.(m);
    else if (m.method === 'Runtime.exceptionThrown')
      errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled') {
      const text = m.params.args.map((a) => a.value ?? a.description).join(' ');
      if (m.params.type === 'error') errors.push(text);
      else if (text.startsWith('perf: '))
        console.log(`${((Date.now() - began) / 1000).toFixed(0).padStart(4)} s  ${text.slice(6)}`);
    }
  };
  const send = (method, params = {}) =>
      new Promise((r) => {
        open.set(++id, r);
        ws.send(JSON.stringify({ id, method, params }));
      }),
    run = async (expression) => {
      const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'page error');
      return result.result.value;
    };
  await send('Runtime.enable');
  await send('Page.enable');
  began = Date.now();
  await send('Page.navigate', { url: 'http://localhost:5290/?perf=1&mobile=0' });
  while (!(await run('!!window.__game')) && !done) {
    if (errors.length) throw new Error(errors[0]);
    await new Promise((r) => setTimeout(r, 250));
  }
  const loading = (Date.now() - began) / 1000,
    q = await run(`(${measure})({ seconds: 8, route: ${route}, only: ${JSON.stringify(only)} })`);

  if (errors.length) console.log(`\nErrors in the game:\n${errors.slice(0, 3).join('\n')}`);
  // ---- the verdict
  let failed = 0;
  const check = (name, ok, text) => {
    if (!ok) failed++;
    console.log(`${ok ? '  ok  ' : ' FAIL '} ${name.padEnd(28)} ${text}`);
  };
  console.log(`\n${q.gpu}\n${q.size.join(' x ')} pixels, loaded in ${loading.toFixed(1)} s\n`);
  for (const [n, d] of Object.entries(q.drives)) {
    check(`${n}: fps`, d.fps >= L.minFps, `${(d.fps ?? 0).toFixed(1)} (at least ${L.minFps})`);
    check(
      `${n}: slow frames`,
      (d.slowFrameMs ?? 1e6) <= L.maxSlowFrameMs,
      `${(d.slowFrameMs ?? 1e6).toFixed(0)} ms (at most ${L.maxSlowFrameMs})`,
    );
    check(`${n}: freeze`, d.freezeMs <= L.maxFreezeMs, `${d.freezeMs.toFixed(0)} ms (at most ${L.maxFreezeMs})`);
    check(`${n}: car moved`, d.metres > (d.near || d.slides != null ? 3 : 10), `${d.metres.toFixed(0)} m`);
  }
  for (const [n, d] of Object.entries(q.drives).filter(([, d]) => d.length)) {
    check(`${n}: arrived`, d.left <= 12, `${d.length - d.left} of ${d.length} m`);
    check(`${n}: set down again`, d.lifted <= 6, `${d.lifted} times (at most 6)`);
  }
  for (const [n, d] of Object.entries(q.drives).filter(([, d]) => d.slides != null))
    check(`${n}: slides`, d.slides > 30, `${d.slides} pictures (at least 30)`);
  for (const [n, d] of Object.entries(q.drives).filter(([, d]) => d.near)) {
    check(`${n}: people around`, d.near >= 40, `${d.near} (at least 40)`);
    check(`${n}: graphics time`, d.gpu <= L.maxGpuMs, `${d.gpu.toFixed(1)} ms (at most ${L.maxGpuMs})`);
  }
  for (const [n, p] of Object.entries(q.places)) {
    check(`${n}: graphics time`, p.gpuMs <= L.maxGpuMs, `${p.gpuMs.toFixed(1)} ms (at most ${L.maxGpuMs})`);
    check(
      `${n}: triangles`,
      p.triangles <= L.maxTriangles,
      `${(p.triangles / 1e6).toFixed(1)} M (at most ${L.maxTriangles / 1e6})`,
    );
    check(`${n}: draw calls`, p.calls <= L.maxDrawCalls, `${p.calls} (at most ${L.maxDrawCalls})`);
  }
  check('Shaders built too late', q.lateShaders <= L.maxLateShaders, `${q.lateShaders} (at most ${L.maxLateShaders})`);
  check(
    'Clothes changing',
    q.shirtChanges <= L.maxShirtChanges && q.shirtChecks > 1000,
    `${q.shirtChanges} in ${q.shirtChecks} checks`,
  );
  check('People inside the car', !q.inCar, `${q.inCar}`);
  check('People behind the police', !q.behind, `${q.behind}`);
  check('Errors in the game', !errors.length, errors[0]?.slice(0, 300) ?? 'none');
  console.log(failed ? `\n${failed} check(s) failed.\n` : '\nThe game runs smoothly.\n');
  if (failed) {
    browser.kill();
    await new Promise((r) => setTimeout(r, 1500));
    const after = await chipLoad();
    if (after > BUSY)
      await finish(2, `Another program is using ${after} % of the graphics chip, so the times above are not reliable.`);
  }
  await finish(+!!failed);
} catch (e) {
  await finish(1, e.stack);
}
