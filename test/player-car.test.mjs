import test from 'node:test';
import assert from 'node:assert/strict';
import { AXLES, cut, FRONT, low, REAR, section, top, WHEEL, width } from '../src/player-body.js';

test('player car: the size of a real saloon, and as wide and long as the collisions think', () => {
  assert.ok(FRONT - REAR > 4.4 && FRONT - REAR < 4.6);
  for (let x = REAR; x <= FRONT; x += 0.05) {
    assert.ok(width(x) < 0.94, `width at ${x}`);
    assert.ok(top(x) < 1.38 && top(x) > low(x) + 0.4, `height at ${x}`);
  }
});
test('player car: every section runs from the sill to the middle of the roof without holes', () => {
  for (let x = REAR; x <= FRONT; x += 0.05) {
    const s = section(x, 6);
    for (const [z, y] of s) assert.ok(Number.isFinite(z) && Number.isFinite(y) && z >= 0 && y > 0.15);
    assert.deepEqual(s.at(-1).slice(0, 2), [0, top(x)]);
    for (let i = 1; i < s.length; i++) assert.ok(Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]) < 0.2);
  }
});
test('player car: the arches leave room for the wheels', () => {
  for (const a of AXLES) for (const d of [-0.2, 0, 0.2]) assert.ok(cut(a + d) > WHEEL + Math.sqrt(WHEEL ** 2 - d * d));
});
