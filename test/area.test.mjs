import test from 'node:test';
import assert from 'node:assert/strict';
import { Area, outline, shrink } from '../src/area.js';

const L = [
  [0, 0],
  [100, 0],
  [100, 40],
  [40, 40],
  [40, 100],
  [0, 100],
];

test('a rectangle can be given by two corners', () => {
  const a = new Area([-10, -5, 30, 25]);
  assert.equal(outline([-10, -5, 30, 25]).length, 4);
  assert.ok(Math.abs(a.dist(-7, 10) - 3) < 1e-9);
  assert.ok(Math.abs(a.nx - 1) < 1e-9, 'the way back leads inwards');
  assert.ok(a.dist(-12, 10) < 0);
  assert.ok(a.nx > 0.99, 'also from outside');
});

test('the inner corner of a bent area counts as edge', () => {
  const a = new Area(L);
  assert.ok(Math.abs(a.dist(30, 30) - Math.hypot(10, 10)) < 1e-9);
  assert.ok(a.dist(60, 60) < 0);
  assert.ok(a.has(20, 80, 15) && !a.has(20, 80, 25));
});

test('the quick answer agrees with the exact one everywhere', () => {
  const a = new Area(L),
    b = new Area(L);
  for (let x = -20; x < 120; x += 3.7)
    for (let z = -20; z < 120; z += 3.7) for (const m of [0, 9]) assert.equal(a.has(x, z, m), b.dist(x, z) > m);
});

test('shrinking keeps every side at its distance, whichever way round the outline runs', () => {
  for (const p of [L, [...L].reverse()]) {
    const a = new Area(p);
    for (const [x, z] of shrink(p, 8)) assert.ok(Math.abs(a.dist(x, z) - 8) < 3.4 && a.d > 7.99);
  }
});
