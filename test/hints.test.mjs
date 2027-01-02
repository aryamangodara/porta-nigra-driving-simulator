import test from 'node:test';
import assert from 'node:assert/strict';
import { Hints } from '../src/hints.js';
import { openWays, Routes } from '../src/routes.js';

/** Runs the hints from one second to another, twice a second; returns [second, name] of each. */
const run = (h, from, to, distance) => {
  const all = [];
  for (let s = from; s < to; s += 0.5) {
    const what = h.update(s, distance(s));
    if (what) all.push([s, what]);
  }
  return all;
};

test('hints: nothing before three minutes, then one message about the sign', () => {
  const h = new Hints();
  assert.deepEqual(
    run(h, 0, 180, (s) => 3000 - s * 8),
    [],
  );
  assert.deepEqual(
    run(h, 180, 300, () => 1500),
    [[180, 'sign']],
  );
});
test('hints: nearer is warmer, further is colder, circles are neither', () => {
  const names = (f) => new Set(run(new Hints(), 0, 479, f).map((q) => q[1]));
  assert.deepEqual(names((s) => 5000 - s * 8), new Set(['sign', 'warmer'])); // prettier-ignore
  assert.deepEqual(names((s) => 1000 + s * 8), new Set(['sign', 'colder'])); // prettier-ignore
  assert.deepEqual(names((s) => 1000 + Math.sin(s / 8) * 70), new Set(['sign'])); // prettier-ignore
});
test('hints: at least 45 seconds apart, and the offer comes once', () => {
  const all = run(new Hints(), 0, 1200, (s) => 9000 - s * 7);
  for (let i = 1; i < all.length; i++) assert.ok(all[i][0] - all[i - 1][0] >= 45, `${all[i]}`);
  assert.equal(all.filter((q) => q[1] === 'offer').length, 1);
  assert.equal(all.filter((q) => q[1] === 'sign').length, 1);
  assert.ok(all.find((q) => q[1] === 'offer')[0] >= 480);
});
test('hints: a leap of the car is no hint', () => {
  const h = new Hints();
  assert.deepEqual(run(h, 300, 420, (s) => (s < 360 ? 2000 : 900)).map((q) => q[1]), ['sign']); // prettier-ignore
  h.moved();
  assert.equal(h.update(430, 3000), null);
});
test('hints: none once the way is shown or the drive is over, and none twice after a break', () => {
  for (const end of ['reveal', 'stop']) {
    const h = new Hints();
    h[end]();
    assert.deepEqual(
      run(h, 0, 900, (s) => 9000 - s * 9),
      [],
    );
    assert.equal(h.shown, end === 'reveal');
    h.start();
    assert.equal(h.shown, false);
  }
  const h = new Hints();
  h.start(500);
  assert.ok(h.offer);
  assert.deepEqual(
    run(h, 500, 560, () => 700),
    [],
  );
});

//  A --100-- B --100-- C        D is next to A, but only the long way round leads there
//  D --300-- E ---------+
const street = (...p) => ({ k: 'residential', p }),
  town = {
    bounds: [-50, -50, 350, 150],
    roads: [
      street([0, 0], [100, 0], [200, 0]),
      street([200, 0], [200, 100]),
      street([200, 100], [0, 100], [0, 40]),
      street([300, 100], [320, 100]), // an island
    ],
  };
test('routes: along the streets, not through the houses', () => {
  const r = new Routes(openWays(town)),
    far = r.to(0, 40),
    near = (x, z, m) => assert.ok(Math.abs(r.distance(far, x, z) - m) < 1e-6, `${r.distance(far, x, z)} m, not ${m}`);
  near(0, 40, 0);
  near(0, 0, 560); // 40 m as the crow flies
  near(200, 100, 260);
  near(100, 0, 460);
  assert.equal(far[r.nearest(300, 100)], Infinity);
  near(300, 100, 260 + 100); // from the island: to the nearest place with a way
});
test('routes: a wall closes a street, a bridge joins what is close', () => {
  const wall = (x, z) => z === 0 && x > 140 && x < 160,
    closed = new Routes(openWays(town, wall));
  assert.equal(closed.to(0, 40)[closed.nearest(0, 0)], Infinity);
  const r = new Routes(openWays(town, wall)).bridge(45);
  assert.ok(Math.abs(r.distance(r.to(0, 40), 0, 0) - 48) < 1e-6);
  const none = new Routes([]);
  assert.equal(none.distance(none.to(0, 0), 0, 0), null);
});
