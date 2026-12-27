import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PART, person } from '../src/body.js';
import { handAngles, skyNow, sunHeight, trierTime } from '../src/trier-time.js';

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
test('sky: follows the sun over Trier through the day and the year', () => {
  // highest sun of the year and of the shortest day: 90 - latitude +- tilt of the earth
  const top = (day) =>
    Math.max(...Array.from({ length: 1440 }, (_, m) => sunHeight(new Date(Date.parse(day) + m * 6e4))));
  assert.ok(Math.abs(top('2026-06-21T00:00Z') - 63.7) < 0.5, top('2026-06-21T00:00Z'));
  assert.ok(Math.abs(top('2026-12-21T00:00Z') - 16.8) < 0.5, top('2026-12-21T00:00Z'));
  // sunset in Trier on 21 June 21:39 and on 21 December 16:33, local time
  assert.ok(Math.abs(sunHeight(new Date('2026-06-21T19:39Z')) + 0.8) < 0.8);
  assert.ok(Math.abs(sunHeight(new Date('2026-12-21T15:33Z')) + 0.8) < 0.8);
  const sky = (t) => skyNow(new Date(t));
  assert.deepEqual(['2026-12-21T12:00Z', '2026-12-21T15:30Z', '2026-12-21T20:00Z'].map(sky), [0, 1, 2]);
  assert.deepEqual(['2026-06-21T12:00Z', '2026-06-21T19:30Z', '2026-06-21T23:00Z'].map(sky), [0, 1, 2]);
});
