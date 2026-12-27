import test from 'node:test';
import assert from 'node:assert/strict';
import { Assist } from '../src/assist.js';
import { Car, Colliders } from '../src/physics.js';
import { defaults } from '../src/tuning.js';
const spec = { L: 4.4, W: 1.8, wb: 2.7, R: 0.33 },
  B = [-300, -300, 300, 300];
const make = (segs) => {
  const col = new Colliders(segs, []),
    car = new Car(spec, () => 1, col, B, defaults());
  car.reset(0, 0, 0);
  return [car, new Assist(car, col, B)];
};
const run = (car, a, secs, touch = {}) => {
  let hit = 0;
  for (let i = 0; i < secs * 60; i++) {
    const inp = a.update(1 / 60, touch);
    car.hitForce = 0;
    for (let k = 0; k < 2; k++) car.step(1 / 120, inp);
    hit = Math.max(hit, car.hitForce);
  }
  return hit;
};
test('easy mode: parked until an arrow is tapped, then cruises', () => {
  const [car, a] = make([]);
  run(car, a, 2);
  assert.ok(Math.abs(car.speed) < 0.3);
  run(car, a, 0.2, { left: true });
  run(car, a, 8);
  assert.ok(car.speed > 11 && car.speed < 18, `speed ${car.speed}`);
});
test('easy mode: does not crash into a wall ahead', () => {
  const [car, a] = make([[70, -40, 70, 40]]);
  a.parked = false;
  const hit = run(car, a, 9);
  assert.ok(hit < 1.5, `hit ${hit}`);
});
test('easy mode: brake stops, holding it reverses', () => {
  const [car, a] = make([]);
  a.parked = false;
  run(car, a, 5);
  run(car, a, 2.2, { brake: true });
  assert.ok(car.speed < 1);
  run(car, a, 2, { brake: true });
  assert.ok(car.speed < -0.5);
});
