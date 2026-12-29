import test from 'node:test';
import assert from 'node:assert/strict';
import { Photo } from '../src/photo.js';

const canvas = { addEventListener() {} },
  camera = (x, y, z) => ({ position: { x, y, z } }),
  car = { x: 10, z: 20, psi: 0 },
  open = (blocked = () => false) => {
    const p = new Photo(canvas, () => 0, blocked);
    p.open(car, camera(4, 2.5, 20));
    return p;
  };

test('photo mode begins where the camera was', () => {
  const { from } = open().view();
  assert.ok(Math.hypot(from[0] - 4, from[1] - 2.5, from[2] - 20) < 0.01, from.join());
});
test('photo mode: W goes into the picture, D to the right, and never too far away', () => {
  const p = open();
  p.update(0.1, new Set(['KeyW']));
  assert.ok(p.x > 10 && Math.abs(p.z - 20) < 1e-6);
  p.update(0.1, new Set(['KeyD'])); // looking along +x, right is +z
  assert.ok(p.z > 20);
  for (let i = 0; i < 600; i++) p.update(0.1, new Set(['KeyW']));
  assert.ok(Math.hypot(p.x - 10, p.z - 20) <= 45);
});
test('photo mode: the camera stays out of houses and above the ground', () => {
  const p = open((x) => x < 6);
  assert.ok(p.view().from[0] >= 6);
  p.pitch = -0.5;
  assert.ok(p.view().from[1] >= 0.25);
});
