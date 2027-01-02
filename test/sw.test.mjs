import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, keep, NAME } from '../src/offline/rules.js';

const SCOPE = 'https://example.org/game/',
  files = { 'index.html': 'aa', 'assets/index-1.js': 'bb', 'data/map.json': 'cc' },
  ask = (path, more = {}) =>
    decide({ method: 'GET', mode: 'cors', url: new URL(path, SCOPE).href, ...more }, SCOPE, files);

test('offline: the page is recognised with every link that leads to it', () => {
  for (const path of ['', 'index.html', '?lang=de', '?beat=3:20&start=uni'])
    assert.equal(ask(path, { mode: 'navigate' }), 'page', path);
  assert.equal(ask('other.html', { mode: 'navigate' }), null);
});
test('offline: files of this release come from the cache, all others do not', () => {
  assert.equal(ask('assets/index-1.js'), 'file');
  assert.equal(ask('assets/index-2.js'), null);
  assert.equal(ask('data/map.json?v=cc'), 'file');
  assert.equal(ask('data/map.json?v=dd'), null, 'the map of another release');
  assert.equal(ask('toString'), null);
});
test('offline: other hosts, other folders and everything that is sent are left alone', () => {
  for (const url of [
    'https://godara.goatcounter.com/count',
    'https://api.open-meteo.com/v1/forecast',
    'https://example.org/other/assets/index-1.js',
    'https://example.org/',
  ])
    assert.equal(ask(url), null, url);
  assert.equal(ask('data/map.json', { method: 'POST' }), null);
});
test('offline: a file is kept under its content', () => {
  assert.equal(keep(SCOPE, 'data/map.json', 'cc'), 'https://example.org/game/data/map.json?v=cc');
  assert.ok(NAME.length > 8, 'the host is shared with other projects');
});
test('offline: the worker never takes over by itself, and only the built game has one', () => {
  const read = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  assert.equal(read('offline/worker.js').match(/skipWaiting/g).length, 1);
  assert.match(read('offline/worker.js'), /'update'\) self\.skipWaiting/);
  assert.match(read('main.js'), /if \(import\.meta\.env\.PROD && !PERF\)\s+keepForLater/);
});
