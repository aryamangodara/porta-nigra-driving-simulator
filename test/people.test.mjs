import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PART, person } from '../src/body.js';
import { handAngles, trierTime } from '../src/trier-time.js';

const file = readFileSync(new URL('../public/data/people.bin', import.meta.url)),
  A = JSON.parse(file.subarray(4, 4 + file.readUInt32LE(0)));

test('bodies are sound and stay light enough for a crowd', () => {
  for (const [o, limit] of [
    [{}, 6500],
    [{ cap: true }, 6500],
    [{ n: 8, soft: false }, 4500],
    [{ n: 5, soft: false, face: false }, 900],
  ]) {
    const g = person(A, o),
      { position: p, aBone: b } = g.attributes;
    assert.ok(g.index.count / 3 <= limit, `${g.index.count / 3} triangles`);
    assert.ok(p.array.every(Number.isFinite) && g.attributes.normal.array.every(Number.isFinite));
    for (let i = 0; i < b.count; i++) {
      assert.ok(b.getX(i) < A.bones.length && b.getY(i) < A.bones.length);
      assert.ok(b.getZ(i) >= 0 && b.getZ(i) <= 1);
      assert.ok(Object.values(PART).includes(b.getW(i)));
    }
  }
});
test('clocks show the time in Trier, in summer and in winter', () => {
  assert.deepEqual(trierTime(new Date('2026-07-01T12:30:00Z')), { h: 14, m: 30 });
  assert.deepEqual(trierTime(new Date('2026-12-27T23:05:00Z')), { h: 0, m: 5 });
});
test('the hour hand moves on between the hours', () => {
  const [h, m] = handAngles({ h: 15, m: 30 });
  assert.ok(Math.abs(h - (3.5 * Math.PI) / 6) < 1e-9 && Math.abs(m - Math.PI) < 1e-9);
});
