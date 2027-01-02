// The sound loops must be smooth: no click where they start again, nothing shrill, and all of them equally loud.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIRES, RATE, REVS, bellTone, blend, dropsLoop, engineLoop, pinkLoop, wingsLoop } from '../src/voices.js';

const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length),
  jump = (a) => {
    let m = 0;
    for (let i = 1; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - a[i - 1]));
    return [Math.abs(a[0] - a.at(-1)), m];
  },
  // share of the energy above f, from a simple low pass of the first order run twice
  above = (a, f) => {
    const k = 1 - Math.exp((-6.28318 * f) / RATE);
    let x = 0,
      y = 0,
      hi = 0,
      all = 0;
    for (const v of a) {
      x += (v - x) * k;
      y += (x - y) * k;
      hi += (v - y) ** 2;
      all += v * v;
    }
    return hi / all;
  };

test('loops join their beginning without a click', () => {
  for (const a of [...REVS.map((r) => engineLoop(r)), pinkLoop(1), dropsLoop(1, 300), wingsLoop()]) {
    const [seam, most] = jump(a);
    assert.ok(seam <= most * 1.05, `${seam} at the seam, ${most} elsewhere`);
    assert.ok(a.every((v) => Math.abs(v) <= 0.81));
  }
});

test('the engine is deep, and its pitch follows the revs', () => {
  for (const rpm of REVS) {
    const a = engineLoop(rpm);
    assert.ok(above(a, 2000) < 0.12, `${rpm}: ${above(a, 2000)}`);
    // the loop repeats itself after each pair of turns: six ignitions
    const lag = Math.round((RATE * 60 * 6) / (rpm * FIRES));
    let same = 0;
    for (let i = 0; i < a.length; i++) same += a[i] * a[(i + lag) % a.length];
    assert.ok(same / a.length / rms(a) ** 2 > 0.75, `${rpm} is not steady`);
  }
});

test('rain is drops and wash, not hiss', () => {
  assert.ok(above(dropsLoop(2, 420), 4000) < 0.05);
  assert.ok(above(pinkLoop(2), 4000) < 0.25);
});

test('blending two loops keeps the loudness', () => {
  for (let rpm = 700; rpm < 6600; rpm += 90) {
    const g = blend(rpm);
    assert.ok(Math.abs(Math.hypot(...g) - 1) < 1e-9);
    assert.ok(g.filter((v) => v > 1e-9).length <= 2);
  }
});

test('a stroke of the bell begins and ends in silence', () => {
  const a = bellTone();
  assert.ok(Math.abs(a[0]) < 0.01 && Math.abs(a.at(-1)) < 0.001);
  assert.ok(a.every((v) => Math.abs(v) <= 0.81));
  const part = (from) => rms(a.slice(from * RATE, (from + 0.5) * RATE));
  assert.ok(part(0) > part(1) && part(1) > part(3), 'it fades');
});
