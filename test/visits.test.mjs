import test from 'node:test';
import assert from 'node:assert/strict';
import { countUrl, EVENTS, HOST, SITE } from '../src/visits.js';
const live = { site: 'example', host: HOST, width: 1512 };

test('counting: a visit, a start and a finish each have their own name', () => {
  const [visit, start, finish] = ['visit', 'start', 'finish'].map((n) => new URL(countUrl(n, live)));
  assert.equal(visit.origin + visit.pathname, 'https://example.goatcounter.com/count');
  assert.deepEqual(
    [visit, start, finish].map((u) => u.searchParams.get('p')),
    ['/', 'start', 'finish'],
  );
  assert.deepEqual(
    [visit, start, finish].map((u) => u.searchParams.get('e')),
    [null, 'true', 'true'],
  );
});
test('counting: only the published game counts', () => {
  for (const not of [
    { site: '' },
    { host: 'localhost' },
    { host: 'someone-else.github.io' },
    { search: '?perf=1&mobile=0' },
    { robot: true },
    { framed: true },
    { own: true },
  ])
    assert.equal(countUrl('visit', { ...live, ...not }), null, JSON.stringify(not));
});
test('counting: of the page before, only the site is sent', () => {
  const from = (referrer) => new URL(countUrl('visit', { ...live, referrer })).searchParams.get('r');
  assert.equal(from('https://example.org/private/page?user=1'), 'https://example.org');
  assert.equal(from(`https://${HOST}/other`), null);
  assert.equal(from(''), null);
});
test('counting: a tagged link says where the visit comes from', () => {
  const from = (search, referrer = 'https://example.org/') =>
    new URL(countUrl('visit', { ...live, search, referrer })).searchParams.get('r');
  assert.equal(from('?from=whatsapp'), 'whatsapp');
  assert.equal(from('?beat=3:42&start=dom&from=LinkedIn'), 'linkedin');
  assert.equal(from('?from=<b>someone@example.org'), 'https://example.org'); // only short, plain words
  assert.equal(from(''), 'https://example.org');
  assert.equal(new URL(countUrl('start', { ...live, search: '?from=x' })).searchParams.get('r'), null);
});
test('counting: the site code is only the code, not the whole address', () => assert.match(SITE, /^[a-z0-9-]*$/));
test('counting: every name is a short plain word, and no address holds a place or a time', () => {
  for (const name of Object.keys(EVENTS)) {
    const url = new URL(countUrl(name, { ...live, search: '?beat=3:42&start=uni' }));
    assert.match(url.searchParams.get('p'), /^(\/|[a-z]+(-[a-z0-9]+)?)$/);
    assert.deepEqual(
      [...url.searchParams.keys()].filter((k) => !['p', 't', 'e', 's', 'rnd'].includes(k)),
      [],
    );
    assert.equal(url.searchParams.get('e'), name === 'visit' ? null : 'true');
  }
  for (const no of ['start-dom', 'toString', '']) assert.equal(countUrl(no, live), null);
});
test('counting: the first three events are what they always were', () =>
  assert.deepEqual(
    ['visit', 'start', 'finish'].map((n) => EVENTS[n]),
    [
      { p: '/', t: 'Opened the game' },
      { p: 'start', t: 'Started driving', e: true },
      { p: 'finish', t: 'Finished the drive', e: true },
    ],
  ));
