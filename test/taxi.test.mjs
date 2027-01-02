import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGS } from '../src/lang.js';
import { rng } from '../src/util.js';
import { fareOf, GUESTS, plan, RANK, RIDES, sound, Taxi, tipOf } from '../src/taxi.js';

const way = (a, b) => 1.3 * Math.hypot(a.x - b.x, a.z - b.z),
  store = (all = {}) => ({ all, getItem: (k) => all[k] ?? null, setItem: (k, v) => (all[k] = v) }),
  DT = 0.1,
  /** Drives a whole shift at speed v, standing at every stop; hit: bumps on every ride. */
  shift = (taxi, v = 12, hit = 0) => {
    const car = { x: RANK.x, z: RANK.z, speed: 0, hitForce: 0 },
      seen = [];
    for (let i = 0; i < 2e5 && taxi.state !== 'done'; i++) {
      const at = taxi.stop;
      if (at) {
        const d = Math.hypot(at.x - car.x, at.z - car.z);
        car.speed = d > 1 ? Math.min(v, d / DT) : 0;
        if (d > 1) {
          car.x += ((at.x - car.x) / d) * car.speed * DT;
          car.z += ((at.z - car.z) / d) * car.speed * DT;
        }
      } else car.speed = 0;
      car.hitForce = taxi.state === 'driving' && taxi.bumps < hit ? 3 : 0;
      const e = taxi.update(DT, car);
      if (e) seen.push(e);
    }
    return seen.filter((e) => e !== 'near');
  };

test('taxi: a whole shift, everything in order', () => {
  const s = store(),
    taxi = new Taxi(s);
  taxi.start(plan(way, rng(4)));
  assert.deepEqual(shift(taxi), [...Array(RIDES).fill(['picked', 'paid']).flat(), 'finished']);
  const bill = taxi.bill();
  assert.equal(bill.fares, taxi.rides.reduce((a, r) => a + fareOf(r.way), 0)); // prettier-ignore
  assert.equal(bill.sum, bill.fares + bill.tips);
  assert.ok(bill.tips > bill.fares * 0.4 && bill.dist > 1500);
  assert.ok(bill.isNew && bill.before === null);
  assert.equal(new Taxi(s).best, bill.sum);
  taxi.start(taxi.rides);
  shift(taxi, 12, 3);
  const worse = taxi.bill();
  assert.ok(!worse.isNew && worse.sum < bill.sum && worse.best === bill.sum);
});
test('taxi: fare and tip', () => {
  assert.equal(fareOf(1000), 2400);
  assert.equal(fareOf(1001), 2600);
  const way = 1000, // 120 s at 30 km/h
    tip = (time, bumps = 0, lost = 0) => tipOf(way, time, bumps, lost);
  assert.equal(tip(60), 1200);
  assert.equal(tip(120), 1200);
  assert.equal(tip(180), 600);
  assert.equal(tip(240), 0);
  assert.equal(tip(9999), 0);
  assert.equal(tip(60, 2), 1000);
  assert.equal(tip(60, 1, 1), 800);
  assert.equal(tip(60, 50, 9), 0);
});
test('taxi: one bump a second at most, and falling into the river costs', () => {
  const taxi = new Taxi(store());
  taxi.start(plan(way, rng(4)));
  const car = { ...RANK, speed: 0, hitForce: 9 };
  while (taxi.state !== 'driving') taxi.update(DT, car);
  const all = taxi.tip;
  car.speed = 9;
  for (let t = 0; t < 2.95; t += DT) taxi.update(DT, car);
  assert.equal(taxi.bumps, 3);
  taxi.fell();
  assert.equal(taxi.tip, Math.max(0, all - 600));
});
test('taxi: driving past is not stopping', () => {
  const taxi = new Taxi(store());
  taxi.start(plan(way, rng(4)));
  for (let t = 0; t < 5; t += DT) taxi.update(DT, { ...RANK, speed: 5, hitForce: 0 });
  assert.equal(taxi.state, 'waiting');
});
test('taxi: 500 shifts, no destination twice, 400 to 1800 m, the university only as the last', () => {
  let up = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const rides = plan(way, rng(seed));
    assert.equal(rides.length, RIDES);
    assert.equal(new Set(rides.map((r) => r.guest.id)).size, RIDES);
    rides.forEach((r, i) => {
      const far = ['forum', 'bib'].includes(r.guest.id);
      if (far) up++;
      assert.ok(r.way >= 400 && r.way <= (far ? 4200 : 1800), `${seed}: ${r.way}`);
      assert.ok(!far || i === RIDES - 1);
    });
  }
  assert.ok(up > 5 && up < 200, `${up}`);
});
test('taxi: every guest speaks every language', () => {
  for (const [code, [, words]] of Object.entries(LANGS))
    if (code !== 'en') for (const g of GUESTS) assert.ok(words[g.wish], `${code}: ${g.wish}`); // prettier-ignore
  assert.equal(new Set(GUESTS.map((g) => g.id)).size, GUESTS.length);
});
test('taxi: a shift goes on after a break, and broken ones do not', () => {
  const a = new Taxi(store());
  a.start(plan(way, rng(9)));
  const car = { ...RANK, speed: 0, hitForce: 0 };
  while (a.state !== 'driving') a.update(DT, car);
  car.speed = 8;
  for (let i = 0; i < 300; i++) a.update(DT, car);
  const s = JSON.parse(JSON.stringify(a.pack()));
  assert.ok(sound(s));
  const b = new Taxi(store());
  b.resume(s, a);
  assert.deepEqual([b.state, b.n, b.tip, b.fare, b.stop], [a.state, a.n, a.tip, a.fare, a.stop]);
  b.resume({ ...s, state: 'out' }, a);
  assert.deepEqual([b.state, b.n], ['waiting', 1]);
  for (const bad of [
    null,
    {},
    { ...s, n: 7 },
    { ...s, state: 'x' },
    { ...s, took: null },
    { ...s, tips: -1 },
    { ...s, rides: [] },
    { ...s, rides: s.rides.map((r) => ['x', ...r.slice(1)]) },
    { ...s, state: 'out', n: 4 },
  ])
    assert.ok(!sound(bad), JSON.stringify(bad));
  for (const text of ['{', 'null', '{"v":1,"best":"x"}', '{"v":2,"best":5}'])
    assert.equal(new Taxi(store({ taxi: text })).best, null);
  assert.equal(new Taxi(null).best, null);
});
