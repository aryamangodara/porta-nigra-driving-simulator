import test from 'node:test';
import assert from 'node:assert/strict';
import { Ghosts, mapSign, Playback, Recorder } from '../src/ghost.js';
import { angDiff } from '../src/util.js';

const MAP = 'abc',
  store = (all = {}) => ({
    all,
    getItem: (k) => all[k] ?? null,
    setItem: (k, v) => (all[k] = v),
    removeItem: (k) => delete all[k],
  }),
  /** Circles of 40 m, 12 m/s, several times through the jump from +π to -π. */
  circle = (t) => ({ x: 300 + 40 * Math.cos(t * 0.3), z: -900 + 40 * Math.sin(t * 0.3), psi: t * 0.3 + Math.PI / 2 }),
  line = (v) => (t) => ({ x: v * t, z: 0, psi: 0 }),
  drive = (way, seconds, dt = 1 / 60) => {
    const r = new Recorder();
    r.start();
    for (let t = 0; t <= seconds; t += dt) r.add(t, way(t));
    return r;
  };

test('ghost: drives within 10 cm and 1 degree of the original', () => {
  const g = Playback.of(drive(circle, 60, 1 / 200).text(MAP), MAP);
  for (let t = 0; t < 59.8; t += 0.037) {
    const a = circle(t),
      b = g.at(t);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.1, `${t}: ${Math.hypot(a.x - b.x, a.z - b.z)}`);
    assert.ok(Math.abs(angDiff(a.psi, b.psi)) < Math.PI / 180, `${t}`);
  }
  assert.deepEqual(g.at(1e6), g.at(60.05), 'it stays at the end');
});
test('ghost: ten minutes stay under 50 kB, more than twenty are not kept', () => {
  assert.ok(drive(circle, 600, 0.05).text(MAP).length < 50000);
  assert.equal(drive(circle, 1300, 0.05).text(MAP), null);
});
test('ghost: frames that take long leave no hole', () => {
  const g = Playback.of(drive(line(10), 20, 0.25).text(MAP), MAP);
  assert.ok(Math.abs(g.at(15).x - 150) < 3);
});
test('ghost: broken, old and foreign data give none', () => {
  const text = drive(circle, 20).text(MAP),
    bad = (change) => JSON.stringify({ ...JSON.parse(text), ...change });
  assert.ok(Playback.of(text, MAP));
  assert.equal(Playback.of(text, 'another map'), null);
  for (const s of [
    null,
    '',
    '{',
    'null',
    '7',
    bad({ v: 0 }),
    bad({ x: 'a' }),
    bad({ way: 5 }),
    bad({ way: '***' }),
    bad({ way: 'AAAA' }),
    bad({ way: '' }),
  ])
    assert.equal(Playback.of(s, MAP), null, String(s).slice(0, 50));
  assert.equal(new Ghosts(MAP, null).load('uni'), null);
  new Ghosts(MAP, null).save('uni', text);
});
test('ghost: one for each start, and none when the storage is full', () => {
  const s = store(),
    g = new Ghosts(MAP, s),
    text = drive(circle, 20).text(MAP);
  g.save('uni', text);
  assert.ok(g.load('uni') && !g.load('porta'));
  s.setItem = () => {
    throw new Error('full');
  };
  g.save('uni', text);
  assert.equal(g.load('uni'), null);
});
test('ghost: the difference for the same way, faster, slower and with a detour', () => {
  const old = Playback.of(drive(line(10), 120).text(MAP), MAP),
    after = (way, seconds) => {
      old.restart();
      let gap = null;
      for (let t = 0; t <= seconds; t += 0.2) gap = old.gap(t, way(t).x, way(t).z);
      return gap;
    };
  assert.ok(Math.abs(after(line(10), 60)) < 0.11);
  assert.ok(Math.abs(after(line(12), 50) + 10) < 0.11, 'ahead: 600 m after 50 s instead of 60');
  assert.ok(Math.abs(after(line(8), 75) - 15) < 0.11, 'behind');
  // 300 m along, then 40 s on another street that is 400 m long and ends 400 m further on
  const detour = (t) =>
    t < 30 ? { x: 10 * t, z: 0 } : t < 70 ? { x: 300 + 10 * (t - 30), z: 80 } : { x: 700 + 10 * (t - 70), z: 0 };
  assert.equal(after(detour, 50), null, 'nothing to compare on the other street');
  assert.ok(Math.abs(after(detour, 80)) < 0.11);
  const stop = (t) => ({ x: 10 * Math.min(t, 20), z: 0 });
  assert.ok(Math.abs(after(stop, 50) - 30) < 0.31, 'standing still costs every second');
});
test('ghost: a way that crosses itself is not mixed up', () => {
  const loop = (t) => ({ x: 60 * Math.sin(t * 0.1), z: 60 * Math.sin(t * 0.2) / 2, psi: 0 }), // prettier-ignore
    old = Playback.of(drive(loop, 120).text(MAP), MAP);
  for (let t = 0; t < 119; t += 0.2) {
    const { x, z } = loop(t),
      gap = old.gap(t, x, z);
    assert.ok(Math.abs(gap) < 3, `${t}: ${gap}`);
  }
});
test('ghost: the sign of the map changes with the map', () => {
  const map = { roads: [{ p: [[0, 1], [5, 5]] }], buildings: [{ p: [[9, 9], [1, 2], [3, 4]] }] }, // prettier-ignore
    a = mapSign(map);
  assert.equal(mapSign(structuredClone(map)), a);
  map.buildings[0].p[1][0] += 0.5;
  assert.notEqual(mapSign(map), a);
});
