import test from 'node:test';
import assert from 'node:assert/strict';
import { Progress } from '../src/progress.js';

/** Drives for some seconds and collects the names on the way. */
const drive = (p, seconds, what) => {
  const names = [];
  for (let t = 0; t < seconds; t++) names.push(...p.update(1, what));
  return names;
};

test('progress: minutes come once each, in order', () => {
  const p = new Progress();
  p.begin();
  assert.deepEqual(drive(p, 59), []);
  assert.deepEqual(drive(p, 1), ['drove-1']);
  assert.deepEqual(drive(p, 700), ['drove-3', 'drove-10']);
});
test('progress: nothing runs on while the game is paused, and a second drive adds no minutes', () => {
  const p = new Progress();
  p.begin();
  drive(p, 50);
  // a pause: update is not called at all
  assert.deepEqual(drive(p, 9), []);
  p.begin();
  assert.deepEqual(drive(p, 900), []);
});
test('progress: stamps of this visit and the parking sign', () => {
  const p = new Progress();
  p.begin();
  assert.deepEqual(p.update(0.1, { stamp: true }), ['sight-1']);
  assert.deepEqual(p.update(0.1, { stamp: true }), []);
  assert.deepEqual(p.update(0.1, { stamp: true, near: true }), ['sight-3', 'near']);
  assert.deepEqual(p.update(0.1, { near: true }), []);
  assert.deepEqual(p.update(0.1, { stamp: true, all: true }), ['sight-all']);
});
