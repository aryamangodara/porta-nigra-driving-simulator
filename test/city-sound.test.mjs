import test from 'node:test';
import assert from 'node:assert/strict';
import { Bells, doppler, Ears, peal, place, strokes } from '../src/city-sound.js';

const view = { x: 0, z: 0, rx: 0, rz: 1 }, // looking along +x: +z is to the right
  car = (x, z) => ({ x, z });

test('city sound: right is right, near is loud, and nothing is heard on one side only', () => {
  assert.ok(place(view, 10, 6).pan > 0.4);
  assert.ok(place(view, 10, -6).pan < -0.4);
  assert.equal(place(view, 10, 0).pan, 0);
  assert.equal(place(view, 0, 500).pan, 0.8);
  assert.ok(place(view, 5, 0).gain > place(view, 15, 0).gain);
  assert.equal(place(view, 0, 0).gain, 1);
});
test('city sound: higher while it comes, lower while it goes, never by more than 8 %', () => {
  assert.ok(doppler(view, 20, 0, -14, 0) > 1.03);
  assert.ok(doppler(view, 20, 0, 14, 0) < 0.97);
  assert.equal(doppler(view, 20, 0, 0, 9), 1);
  assert.equal(doppler(view, 20, 0, -99, 0), 1.08);
  assert.equal(doppler(view, 0, 0, 5, 5), 1);
});
test('city sound: two cars equally far away do not take turns', () => {
  const ears = new Ears(1),
    [a, b] = [car(10, 0), car(-10, 0)];
  ears.update(0.02, [a, b], view);
  const first = ears.voices[0].car;
  for (let i = 0; i < 50; i++) {
    a.x = 10 + Math.sin(i) * 0.9;
    ears.update(0.02, i % 2 ? [a, b] : [b, a], view);
    assert.equal(ears.voices[0].car, first);
    assert.ok(ears.voices[0].on);
  }
});
test('city sound: a voice changes its car only after it has faded', () => {
  const ears = new Ears(2),
    [a, b, c] = [car(10, 0), car(12, 0), car(30, 0)],
    all = [a, b, c];
  ears.update(0.02, all, view);
  assert.deepEqual(new Set(ears.voices.map((v) => v.car)), new Set([a, b]));
  c.x = 3;
  let steps = 0;
  while (!ears.voices.some((v) => v.on && v.car === c) && steps < 100) {
    ears.update(0.02, all, view);
    steps++;
  }
  assert.ok(steps >= 14 && steps < 25, `${steps} steps`);
  ears.update(0.02, [], view);
  assert.ok(ears.voices.every((v) => !v.on));
});
test('bells: pairs for the quarters, then the hour, and never longer than 20 seconds', () => {
  assert.deepEqual(strokes(0, 0), { pairs: 4, hours: 12 });
  assert.deepEqual(strokes(0, 15), { pairs: 1, hours: 0 });
  assert.deepEqual(strokes(12, 0), { pairs: 4, hours: 12 });
  assert.deepEqual(strokes(23, 45), { pairs: 3, hours: 0 });
  assert.deepEqual(strokes(13, 0), { pairs: 4, hours: 1 });
  assert.equal(strokes(12, 7), null);
  const longest = peal(strokes(12, 0));
  assert.equal(longest.length, 20);
  assert.ok(longest.at(-1)[0] + 4 < 20, 'with the last stroke fading');
});
test('bells: once per quarter, and not after a pause', () => {
  const b = new Bells();
  assert.equal(b.update(0, { h: 9, m: 0 }), null, 'the game has just begun');
  assert.equal(b.update(1, { h: 9, m: 0 }), null);
  for (let s = 2; s < 20; s++) b.update(s, { h: 9, m: 14 });
  assert.deepEqual(b.update(20, { h: 9, m: 15 }), { pairs: 1, hours: 0 });
  assert.equal(b.update(21, { h: 9, m: 15 }), null);
  b.update(22, { h: 9, m: 29 });
  assert.equal(b.update(60, { h: 9, m: 30 }), null, 'missed while paused');
});
