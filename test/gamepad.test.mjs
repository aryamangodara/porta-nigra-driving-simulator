import test from 'node:test';
import assert from 'node:assert/strict';
import { BUTTON, Gamepads, neighbour, read, Repeat, rumble, shape } from '../src/gamepad.js';

const pad = ({ down = [], axes = [0, 0, 0, 0], index = 0, mapping = 'standard', rt = 0 } = {}) => ({
  index,
  mapping,
  axes,
  buttons: Array.from({ length: 17 }, (_, i) =>
    i === BUTTON.RT ? { pressed: rt > 0, value: rt } : { pressed: down.includes(i), value: +down.includes(i) },
  ),
});

test('gamepad: dead zone and curve are as they always were', () => {
  for (let x = -1; x <= 1; x += 0.01)
    assert.equal(shape(x), Math.abs(x) > 0.08 ? Math.sign(x) * ((Math.abs(x) - 0.08) / 0.92) ** 1.4 : 0);
  assert.equal(read(pad({ axes: [1, 0, 0, 0] })).steer, 1);
  assert.equal(read(pad({ axes: [0.07, 0] })).steer, 0);
});
test('gamepad: a held button counts once, the very first press counts too', () => {
  const g = new Gamepads(),
    a = pad({ down: [BUTTON.A] });
  assert.ok(g.read([null, a]).pressed.has(BUTTON.A));
  assert.equal(g.read([null, a]).pressed.size, 0);
  assert.equal(g.read([null, a]).handbrake, 1);
  g.read([null, pad()]);
  assert.ok(g.read([null, a]).pressed.has(BUTTON.A));
});
test('gamepad: what is pressed in a menu does nothing in the car until it is let go', () => {
  const g = new Gamepads(),
    b = pad({ down: [BUTTON.B] });
  g.take(g.read([b]));
  assert.equal(g.read([b]).horn, 0);
  g.read([pad()]);
  assert.equal(g.read([b]).horn, 1);
});
test('gamepad: the one used last, and only real ones', () => {
  const g = new Gamepads();
  assert.equal(g.read([null, undefined]), null);
  assert.equal(g.read(undefined), null);
  assert.equal(g.read([pad({ mapping: '', down: [0] })]), null);
  assert.equal(g.read([pad()]), null, 'not before it is used');
  const both = (one, two) => g.read([pad(one), pad({ ...two, index: 1 })]).pad.index;
  assert.equal(both({ rt: 1 }, {}), 0);
  assert.equal(both({}, { down: [3] }), 1);
  assert.equal(both({}, {}), 1);
  assert.equal(g.gone(0), false);
  assert.equal(g.gone(1), true);
  assert.equal(g.read([pad()]), null);
});
test('gamepad: a held stick moves the choice at once, after 350 ms, then every 120 ms', () => {
  const r = new Repeat(),
    at = [];
  for (let ms = 0; ms < 700; ms += 10) if (r.update(0.01, [0, 1])) at.push(ms);
  assert.equal(at[0], 0);
  assert.ok(Math.abs(at[1] - 350) <= 10 && Math.abs(at[2] - at[1] - 120) <= 10, `${at}`);
  assert.equal(r.update(0.01, [0, 0]), null);
  assert.deepEqual(r.update(0.01, [0, 1]), [0, 1]);
  assert.deepEqual(read(pad({ axes: [0.9, -0.6] })).way, [1, 0]);
  assert.deepEqual(read(pad({ down: [BUTTON.UP] })).way, [0, -1]);
});
test('gamepad: finds the neighbour in a layout of buttons', () => {
  const r = (x, y, w = 100, h = 40) => ({ x, y, w, h }),
    //  0         1
    //  2 (wide)
    //  3    4    5
    all = [r(0, 0), r(200, 0), r(0, 60, 300), r(0, 120, 80), r(110, 120, 80), r(220, 120, 80)];
  for (const [from, dx, dy, to] of [
    [0, 1, 0, 1],
    [1, -1, 0, 0],
    [1, 0, 1, 2],
    [2, 0, 1, 4],
    [3, 1, 0, 4],
    [4, 1, 0, 5],
    [5, 0, -1, 2],
    [0, 0, -1, 0],
    [5, 0, 1, 5],
  ])
    assert.equal(neighbour(all, from, dx, dy), to, `${from} ${dx},${dy}`);
  assert.ok([0, 1].includes(neighbour(all, 2, 0, -1)));
});
test('gamepad: one that cannot vibrate is no error', () => {
  rumble(null, 100, 1, 1);
  rumble({}, 100, 1, 1);
  rumble({ vibrationActuator: { playEffect: () => Promise.reject(new Error('no')) } }, 100, 1, 1);
  rumble({ vibrationActuator: { playEffect: () => { throw new Error('no'); } } }, 100, 1, 1); // prettier-ignore
});
