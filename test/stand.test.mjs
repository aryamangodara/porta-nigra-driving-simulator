import test from 'node:test';
import assert from 'node:assert/strict';
import { stand } from '../src/stand.js';
import { Car, Colliders } from '../src/physics.js';
import { defaults } from '../src/tuning.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} instead of ${b}`);
const on = (h, psi = 0) => stand(h, 0, 0, psi, 1.4, -1.3, 0.77);

test('stand: flat ground leaves the car level', () => {
  const g = on(() => 3);
  near(g.y, 3);
  near(g.pitch, 0);
  near(g.roll, 0);
  g.wheels.forEach((w) => near(w, 0));
});
test('stand: on an even slope all wheels touch and the body tilts as a whole', () => {
  for (const psi of [0, 0.7, 2, -2.4]) {
    const g = on((x, z) => 0.3 * x - 0.2 * z, psi);
    near(g.y, 0);
    near(Math.tan(g.pitch), 0.3 * Math.cos(psi) - 0.2 * Math.sin(psi));
    near(-Math.tan(g.roll), -0.3 * Math.sin(psi) - 0.2 * Math.cos(psi));
    g.wheels.forEach((w) => near(w, 0));
  }
});
test('stand: a hole under one wheel moves that wheel, within the travel of its spring', () => {
  const g = on((x, z) => (x > 0 && z > 0 ? -1 : 0));
  assert.ok(g.wheels[0] < 0 && g.wheels.every((w) => Math.abs(w) <= 0.13));
});
test('stand: a ridge between the axles does not come through the floor', () => {
  assert.ok(on((x) => Math.max(0, 0.8 - Math.abs(x))).y >= 0.8 - 0.15);
});

/** Drives on a slope that rises by `rise` per metre towards +x, the nose pointing down it. */
const bank = (rise, inp, secs) => {
  const c = new Car({ wb: 2.69, R: 0.335 }, () => 3, new Colliders([], []), [-1e5, -1e5, 1e5, 1e5], defaults());
  c.slope = () => [rise, 0];
  c.reset(0, 0, Math.PI);
  for (let i = 0; i < secs * 120; i++) c.step(1 / 120, { throttle: 0, brake: 0, steer: 0, handbrake: 0, ...inp });
  return c;
};
test('reverse: pulls the car back up even a steep bank', () => {
  for (const rise of [0, 0.1, 0.25, 0.6]) {
    const c = bank(rise, { brake: 1 }, 3);
    assert.ok(c.x > 4, `only ${c.x.toFixed(1)} m back at a slope of ${rise}`);
  }
});
test('reverse: stays below 40 km/h', () => assert.ok(Math.abs(bank(0, { brake: 1 }, 12).speed) < 11.1));
