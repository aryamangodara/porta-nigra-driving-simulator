// node --test : drives the real controller headlessly through standard manoeuvres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Car, Colliders } from '../src/physics.js';
import { changed, defaults, sanitize, SPEC } from '../src/tuning.js';
import { Telemetry } from '../src/telemetry.js';

const H = 1 / 120,
  ASPHALT = 1,
  GRAVEL = 6;
const I = (throttle = 0, brake = 0, steer = 0, handbrake = 0, boost = 0) => ({
  throttle,
  brake,
  steer,
  handbrake,
  boost,
});
function drive(sec, input, { tune = {}, code = ASPHALT, v = 0, walls = [] } = {}) {
  const c = new Car({ wb: 2.63, R: 0.325 }, () => code, new Colliders(walls, []), [-1e5, -1e5, 1e5, 1e5], {
    ...defaults(),
    ...tune,
  });
  c.telemetry = new Telemetry();
  c.vx = v;
  const beta = [];
  for (let i = 0; i < sec * 120; i++) {
    c.step(H, input(i * H, c));
    beta.push(Math.abs(c.beta) * 57.3);
  }
  assert.ok([c.x, c.z, c.psi, c.vx, c.vz, c.heave, c.pitch, c.roll].every(Number.isFinite));
  return { c, beta, peak: Math.max(...beta), kmh: Math.hypot(c.vx, c.vz) * 3.6 };
}
const flick = (t) => I(1, 0, 1, t < 0.5),
  release = (t) => I(1, 0, t < 1.2 ? 1 : 0, t < 0.4);

test('sits still on its springs', () => {
  const { c } = drive(3, () => I());
  assert.equal(c.x, 0);
  assert.ok(Math.abs(c.heave) < 0.005);
  const W = c.wheels.reduce((a, w) => a + w.N, 0);
  assert.ok(Math.abs(W - c.m * 9.81) < 60);
});
test('suspension loads the outside and rear wheels', () => {
  const turn = drive(2, () => I(0.4, 0, 0.5), { v: 14 }).c;
  assert.ok(turn.wheels[1].N > turn.wheels[0].N);
  assert.ok(turn.roll < 0);
  const go = drive(1, () => I(1)).c;
  assert.ok(go.wheels[2].N > go.wheels[0].N);
});
test('normal cornering does not break into a drift', () =>
  assert.equal(drive(4, () => I(0.4, 0, 0.5), { v: 14 }).c.telemetry.driftTime, 0));
for (const v of [12, 20, 28])
  test(`handbrake flick at ${(v * 3.6) | 0} km/h drifts without spinning`, () => {
    const r = drive(5, flick, { v });
    assert.ok(
      r.beta.slice(240).every((b) => b > 12 && b < 75),
      `peak ${r.peak}`,
    );
    assert.equal(r.c.telemetry.spinouts, 0);
  });
test('letting go of the steering recovers', () => {
  const r = drive(5, release, { v: 20 });
  assert.ok(r.peak > 25);
  assert.ok(r.beta.at(-1) < 4);
  assert.ok(!r.c.drifting);
});
test('gravel is looser than asphalt', () => {
  const a = drive(4, () => I(1, 0, 1), { v: 18 }),
    g = drive(4, () => I(1, 0, 1), { v: 18, code: GRAVEL });
  assert.equal(g.c.surface, 'gravel');
  assert.ok(g.peak > a.peak * 2);
});
test('each tuning value does its job', () => {
  const at = (tune) => drive(5, flick, { v: 18, tune });
  assert.ok(
    drive(4, () => I(1), { tune: { forwardForce: 12000 } }).kmh >
      drive(4, () => I(1), { tune: { forwardForce: 4000 } }).kmh + 15,
  );
  const lat = (g) => Math.abs(drive(3, () => I(0.4, 0, 1), { v: 20, tune: { lateralGrip: g } }).c.psi);
  assert.ok(lat(1.5) > lat(0.7) * 1.2);
  assert.ok(at({ slipThreshold: 28 }).c.telemetry.driftTime < at({ slipThreshold: 6 }).c.telemetry.driftTime);
  assert.ok(at({ counterSteer: 0 }).peak > at({ counterSteer: 1 }).peak + 5);
  assert.ok(at({ angularDamping: 0.5 }).peak > at({ angularDamping: 3 }).peak + 10);
  assert.ok(
    drive(1.5, flick, { v: 18, tune: { boostRate: 1 } }).c.boost >
      drive(1.5, flick, { v: 18, tune: { boostRate: 0.1 } }).c.boost * 3,
  );
});
test('boost only fills in a slide and adds speed when spent', () => {
  assert.equal(drive(3, () => I(1)).c.boost, 0);
  const run = (b) => drive(5, (t) => I(1, 0, t < 1.2 ? 1 : 0, t < 0.4, b && t > 3), { v: 20 });
  const on = run(1),
    off = run(0);
  assert.ok(on.kmh > off.kmh + 5);
  assert.ok(on.c.boost < off.c.boost);
});
test('telemetry records spinouts with cause, and exports CSV', () => {
  const { c } = drive(4, () => I(0, 0, 1, 1), { v: 26, tune: { angularDamping: 0, counterSteer: 0 } }),
    T = c.telemetry;
  assert.equal(T.spinouts, 1);
  const e = T.events.find((k) => k.type === 'spinout');
  assert.equal(e.cause, 'handling');
  assert.ok(Math.abs(e.slip) > 100);
  const L = T.csv().trim().split('\n');
  assert.equal(L.length, T.rows.length + 1);
  assert.ok(L.every((l) => l.split(',').length === 11));
  assert.ok(Math.abs(T.rows.length - 80) <= 6);
});
test('reversing is not a spinout', () => assert.equal(drive(4, () => I(0, 1)).c.telemetry.spinouts, 0));
test('walls stop the car', () => {
  const { c } = drive(5, () => I(1), { v: 15, walls: [[30, -20, 30, 20]] });
  assert.ok(c.x < 28);
});
test('grass slows the car a little, but does not hold it', () => {
  const GRASS = 4,
    after = (code) => drive(5, () => I(1), { code }).kmh;
  assert.ok(after(GRASS) > 50, `only ${after(GRASS).toFixed(0)} km/h after 5 s`);
  assert.ok(after(GRASS) < after(ASPHALT) * 0.8);
  // a bend at 50 km/h is driven, not slid through
  const bend = drive(3, (t, c) => I(c.speed < 14 ? 0.6 : 0, 0, 1), { code: GRASS, v: 14 });
  assert.ok(bend.peak < 20, `slides ${bend.peak.toFixed(0)}°`);
  // and a bank does not stop it
  const c = new Car({ wb: 2.63, R: 0.325 }, () => GRASS, new Colliders([], []), [-1e5, -1e5, 1e5, 1e5], defaults());
  c.slope = () => [0.2, 0];
  for (let i = 0; i < 8 * 120; i++) c.step(H, I(1));
  assert.ok(c.speed * 3.6 > 25, `only ${(c.speed * 3.6).toFixed(0)} km/h up the bank`);
});
test('only changed tuning is saved, and old saved defaults give way to the new ones', () => {
  assert.deepEqual(changed(defaults()), { v: 2 });
  const mine = { ...defaults(), forwardForce: 7600, slipThreshold: 14 };
  assert.deepEqual(sanitize(changed(mine)), mine);
  const old = sanitize({ ...defaults(), forwardForce: 7600, lateralGrip: 1.05, gravel: 0.6, boostRate: 0.5 });
  assert.deepEqual(old, { ...defaults(), boostRate: 0.5 });
});
test('saved tuning is validated', () => {
  const t = sanitize({ forwardForce: 9000, gravel: 99, lateralGrip: 'x', evil: 1 });
  assert.equal(t.forwardForce, 9000);
  assert.equal(t.gravel, SPEC.gravel[0]);
  assert.equal(t.lateralGrip, SPEC.lateralGrip[0]);
  assert.ok(!('evil' in t));
});
