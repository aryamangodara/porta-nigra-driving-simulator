import test from 'node:test';
import assert from 'node:assert/strict';
import { crosses, detour, inCar, pushOut } from '../src/avoid.js';
const car = (a) => ({ x: 5, z: -3, fwd: [Math.cos(a), Math.sin(a)] });
test('people: walk round a standing car from every side and arrive', () => {
  for (let turn = 0; turn < 6; turn++)
    for (let k = 0; k < 24; k++) {
      const c = car(turn * 0.55),
        a = (k / 24) * 6.283,
        end = [c.x - Math.cos(a) * 7, c.z - Math.sin(a) * 7];
      let x = c.x + Math.cos(a) * 7,
        z = c.z + Math.sin(a) * 7,
        to = end;
      for (let i = 0; i < 1200 && Math.hypot(end[0] - x, end[1] - z) > 0.3; i++) {
        if (crosses(c, x, z, ...to)) to = detour(c, x, z, ...end) ?? assert.fail('no way round');
        const d = Math.hypot(to[0] - x, to[1] - z);
        if (d < 0.3) to = end;
        else {
          x += ((to[0] - x) / d) * 0.03;
          z += ((to[1] - z) / d) * 0.03;
        }
        assert.ok(!inCar(c, x, z, -0.01), 'never inside the car');
      }
      assert.ok(Math.hypot(end[0] - x, end[1] - z) <= 0.3, 'arrives');
    }
});
test('people: a car that rolls into somebody pushes them out', () => {
  const c = car(0.7);
  for (const [dx, dz] of [
    [0.1, 0.1],
    [2, 1],
    [-1, 0.4],
  ]) {
    const p = pushOut(c, c.x + dx, c.z + dz);
    assert.ok(!inCar(c, ...p, -0.01));
  }
  assert.equal(pushOut(c, c.x + 9, c.z), null);
});
