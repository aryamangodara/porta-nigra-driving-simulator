import test from 'node:test';
import assert from 'node:assert/strict';
import { rows, BollardRow } from '../src/bollard-logic.js';
import { Car, Colliders } from '../src/physics.js';
import { defaults } from '../src/tuning.js';
const line = () => [-4, -2, 0, 2, 4].map((z) => [60, z, 0.1]);
test('bollards: neighbours form one row', () => {
  assert.deepEqual(
    rows([
      [0, 0],
      [2, 0],
      [50, 0],
      [4, 0],
    ]).map((r) => r.length),
    [3, 1],
  );
});
test('bollards: open for a fast car, never rise under it, then close', () => {
  const poles = line(),
    row = new BollardRow(poles),
    car = new Car(
      { L: 4.4, W: 1.8, wb: 2.7, R: 0.33 },
      () => 1,
      new Colliders([], poles),
      [-300, -300, 300, 300],
      defaults(),
    );
  car.reset(0, 0, 0);
  row.step(1 / 60, [car]);
  assert.equal(row.open, false);
  assert.ok(
    poles.every((p) => p[2] > 0),
    'solid while up',
  );
  const drive = (secs, inp) => {
    for (let i = 0; i < secs * 60; i++) {
      for (let k = 0; k < 2; k++) car.step(1 / 120, { throttle: 0, brake: 0, steer: 0, handbrake: 0, ...inp });
      row.step(1 / 60, [car]);
    }
  };
  while (car.x < 59) drive(1 / 60, { throttle: 1 });
  assert.equal(car.hitForce, 0, 'passed without a hit');
  car.reset(60, 0, 0);
  drive(6, {});
  assert.equal(row.down, 1, 'stays down under a parked car');
  car.reset(150, 0, 0);
  drive(5, {});
  assert.equal(row.down, 0);
  assert.ok(
    poles.every((p) => p[2] === 0.1),
    'solid again',
  );
});
test('bollards: ignore a car driving away or past', () => {
  const row = new BollardRow(line());
  row.step(1 / 60, [{ x: 45, z: 0, vx: -10, vz: 0 }]);
  assert.equal(row.open, false);
  row.step(1 / 60, [{ x: 45, z: 20, vx: 14, vz: 0 }]);
  assert.equal(row.open, false);
});
