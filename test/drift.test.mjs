import test from 'node:test';
import assert from 'node:assert/strict';
import { DriftScore } from '../src/drift.js';
import { Car, Colliders } from '../src/physics.js';
import { defaults } from '../src/tuning.js';

const H = 1 / 120,
  store = (all = {}) => ({ all, getItem: (k) => all[k] ?? null, setItem: (k, v) => (all[k] = v) }),
  /** A made-up car; it leaves the spot where it started, unless it is told to stay. */
  car = (deg, v = 15, more = {}) => ({ x: 0, z: 0, vx: v, vz: 0, beta: deg / 57.2958, drifting: deg >= 10, reverse: false, hitForce: 0, ...more }), // prettier-ignore
  run = (s, c, sec, stay = false) => {
    const seen = [];
    for (let i = 0; i < Math.round(sec / H); i++) {
      if (!stay) c.x += c.vx * H;
      const e = s.update(H, c);
      if (e) seen.push(e);
    }
    return seen;
  };

test('drift points: 35 degrees at 15 m/s for 3 seconds give 790', () => {
  const s = new DriftScore(store());
  assert.deepEqual(run(s, car(35), 3), []);
  const [e] = run(s, car(0), 1);
  assert.equal(e.type, 'bank');
  assert.ok(Math.abs(e.points - 790) <= 20, `${e.points}`);
  assert.equal(s.sum, e.points);
});
test('drift points: a hit or a spinout loses this slide only', () => {
  const s = new DriftScore(store());
  run(s, car(35), 3);
  run(s, car(0), 1);
  const before = s.sum;
  run(s, car(35), 2);
  assert.equal(run(s, car(35, 15, { hitForce: 3 }), 0.05)[0].type, 'lost');
  assert.equal(s.sum, before);
  run(s, car(35), 2);
  const lost = run(s, car(120), 0.5);
  assert.deepEqual(lost.map((e) => [e.type, e.chain]), [['lost', 1]]); // prettier-ignore
  assert.equal(s.sum, before);
});
test('drift points: the multiplier rises to five and falls after two seconds', () => {
  const s = new DriftScore(store()),
    chains = [];
  for (let i = 0; i < 7; i++) {
    run(s, car(35), 1);
    chains.push(run(s, car(0), 1.5)[0].chain);
  }
  assert.deepEqual(chains, [1, 2, 3, 4, 5, 5, 5]);
  run(s, car(0), 1);
  run(s, car(35), 1);
  assert.equal(run(s, car(0), 1)[0].chain, 1);
});
test('drift points: short, slow and backward slides give nothing, a moment of grip does not end one', () => {
  const s = new DriftScore(store());
  run(s, car(35), 0.5);
  run(s, car(35, 4), 3);
  run(s, car(35, 15, { reverse: true }), 3);
  assert.deepEqual(run(s, car(0), 1), []);
  assert.equal(s.sum, 0);
  run(s, car(35), 1);
  run(s, car(5), 0.3);
  run(s, car(35), 1);
  assert.equal(run(s, car(0), 1).length, 1);
});
test('drift points: circles on one spot are worth half after 15 s and nothing after 30 s', () => {
  const s = new DriftScore(store()),
    c = car(35);
  run(s, c, 15, true);
  const a = s.points;
  run(s, c, 15, true);
  const b = s.points;
  run(s, c, 20, true);
  assert.ok(Math.abs((b - a) / a - 0.5) < 0.01);
  assert.ok(s.points - b < 10);
});
test('drift points: the best is kept, but not with changed handling', () => {
  const s = store(),
    a = new DriftScore(s);
  for (let i = 0; i < 240; i++) a.update(H, car(50), false);
  for (let i = 0; i < 120; i++) a.update(H, car(0), false);
  assert.ok(a.sum > 0 && a.best === 0 && !s.all.drift);
  run(a, car(35), 2);
  run(a, car(0), 1);
  const b = new DriftScore(s);
  assert.ok(b.best > 0 && b.total >= b.best && b.sum === 0);
  for (const bad of ['{', 'null', '{"v":1,"best":"x","total":4}'])
    assert.equal(new DriftScore(store({ drift: bad })).best, 0);
  assert.equal(new DriftScore(null).best, 0);
});
const real = (sec, input, v = 0) => {
  const c = new Car({ wb: 2.63, R: 0.325 }, () => 1, new Colliders([], []), [-1e5, -1e5, 1e5, 1e5], defaults()),
    s = new DriftScore(store()),
    seen = [];
  c.vx = v;
  for (let i = 0; i < sec * 120; i++) {
    c.step(H, { throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: 0, ...input(i * H) });
    const e = s.update(H, c);
    if (e) seen.push(e);
  }
  return { s, seen };
};
test('drift points, real car: a minute straight on and normal bends give nothing', () => {
  assert.equal(real(60, () => ({ throttle: 1 })).s.sum, 0);
  assert.equal(real(8, () => ({ throttle: 0.4, steer: 0.5 }), 14).s.sum, 0);
});
test('drift points, real car: a good slide brings a few hundred to two thousand', () => {
  const { s, seen } = real(8, (t) => ({ throttle: t < 4 ? 1 : 0.3, steer: t < 3 ? 1 : 0, handbrake: +(t < 0.5) }), 17);
  assert.equal(seen[0]?.type, 'bank');
  assert.ok(s.top > 300 && s.top < 2500, `${s.top}`);
});
