import test from 'node:test';
import assert from 'node:assert/strict';
import { SIGHTS, Sights, sightAt } from '../src/sights.js';
import { BRIDGE_SPAWN, DECKS, KORN_SPAWN, UNI_AT, WEST_SPAWN } from '../src/places.js';
import { BAY } from '../src/arrival.js';

const store = (all = {}) => ({ getItem: (k) => all[k] ?? null, setItem: (k, v) => (all[k] = v), all }),
  car = (x, z, speed = 0) => ({ x, z, speed });

test('sights: ten different ones, found where they are', () => {
  assert.equal(SIGHTS.length, 10);
  assert.equal(new Set(SIGHTS.map((s) => s.id)).size, 10);
  for (const s of SIGHTS) assert.equal(sightAt(...s.at[0]), s, s.name);
  const { a, b } = DECKS.roman;
  assert.equal(sightAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).id, 'bridge');
  assert.equal(sightAt(KORN_SPAWN[0], KORN_SPAWN[1]).id, 'georg');
  assert.equal(sightAt(WEST_SPAWN[0], WEST_SPAWN[1]).id, 'west');
  assert.equal(sightAt(BRIDGE_SPAWN[0], BRIDGE_SPAWN[1]), null);
  assert.equal(sightAt(BAY.x, BAY.z), null, 'the goal stays a secret');
});
test('sights: a stamp needs a drive, comes once and is remembered', () => {
  const s = store(),
    q = new Sights(s);
  assert.equal(q.update(1, car(0, 0)), null, 'only put there');
  assert.equal(q.update(4, car(0, 0, 15)).id, 'porta');
  assert.equal(q.update(4, car(0, 0, 15)), null, 'once');
  q.jumped();
  assert.equal(q.update(1, car(-85, 392, 5)), null, 'jumped there');
  assert.equal(q.update(9, car(-85, 392, -5)).id, 'dom');
  assert.deepEqual([...new Sights(s).found], ['porta', 'dom']);
});
test('sights: no two overlap', () => {
  for (const a of SIGHTS)
    for (const b of SIGHTS)
      if (a !== b) for (const p of a.at) for (const q of b.at) assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) > a.r + b.r, `${a.name}, ${b.name}`); // prettier-ignore
});
test('sights: who has the seven old stamps keeps them and has three to go', () => {
  const q = new Sights(store({ sights: '["porta","markt","dom","hbf","georg","bridge","west"]' }));
  assert.equal(q.found.size, 7);
  assert.equal(q.all, false);
  assert.equal(q.update(9, car(...UNI_AT, 9)).id, 'uni');
});
test('sights: broken or missing storage does no harm', () => {
  assert.equal(new Sights(store({ sights: '{' })).found.size, 0);
  assert.deepEqual([...new Sights(store({ sights: '["dom","x",3]' })).found], ['dom']);
  const q = new Sights(null);
  assert.equal(q.update(9, car(0, 0, 9)).id, 'porta');
});
