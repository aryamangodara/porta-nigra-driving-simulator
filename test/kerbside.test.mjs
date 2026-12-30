import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bends, lanesReach, offRoad, openStreets, parkedAt } from '../src/kerbside.js';

const map = JSON.parse(readFileSync(new URL('../public/data/map.json', import.meta.url)));
const WIDE = 1.9;
test('parked cars leave the lane free on every street', () => {
  for (const q of map.roads) {
    if (!q.nd || q.k === 'service' || q.k.startsWith('secondary') || q.minor || q.w < 5) continue;
    // the lane that the traffic keeps to, and half a car
    const lane = (q.o ? -0.75 : Math.min(q.w / 4, 1.35)) + 0.95;
    assert.ok(parkedAt(q, WIDE) - WIDE / 2 > lane + 0.1, `${q.n}, ${q.w} m`);
    assert.ok(parkedAt(q, WIDE) - WIDE / 2 >= lanesReach(q));
  }
});
test('nobody parks in a bend', () => {
  assert.deepEqual(
    bends([
      [0, 0],
      [10, 0],
      [20, 0.5],
      [28, 6],
    ]),
    [[20, 0.5]],
  );
});
test('a traffic light never stands on the carriageway', () => {
  const surf = (x) => (Math.abs(x) < 6 ? 1 : 3); // a road 12 m wide
  for (const x of [-7, -5.8, -2, 0, 3, 5.9, 8]) {
    const [px] = offRoad(surf, x, 0, 1, 0);
    assert.ok(Math.abs(px) >= 6.4, `${x} went to ${px}`);
    assert.ok(Math.abs(px - x) < 6.8, 'to the nearer side');
  }
  assert.deepEqual(offRoad(surf, 9, 4, 1, 0), [9, 4]);
  assert.equal(
    offRoad(() => 1, 0, 0, 1, 0),
    null,
  );
});
test('traffic avoids streets that end at a wall, and what leads only there', () => {
  // a - b - c - d in a line, a side street b - e, and a wall between c and d
  const at = { a: [0, 0], b: [20, 0], c: [40, 0], d: [60, 0], e: [20, 30] },
    edge = (na, nb) => {
      const [a, b] = [at[na], at[nb]],
        L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { na, nb, a, b, L, d: [(b[0] - a[0]) / L, (b[1] - a[1]) / L], off: [0] };
    },
    edges = ['ab', 'ba', 'bc', 'cb', 'cd', 'dc', 'be', 'eb'].map((k) => edge(...k)),
    left = openStreets(edges, (x, z) => Math.abs(x - 50) < 0.5 && Math.abs(z) < 5).map((e) => e.na + e.nb);
  assert.deepEqual(left, ['ab', 'ba', 'cb', 'be', 'eb']);
  assert.equal(openStreets(edges, () => false).length, edges.length);
});
test('the house across the Dominikanerstraße is open below', () => {
  const b = map.buildings.find((q) => q.k === 'bridge' && Math.hypot(q.p[0][0] - 104, q.p[0][1] - 407) < 3);
  assert.equal(b.mn, 1);
});
