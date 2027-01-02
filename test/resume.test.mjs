import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, SavedDrive, unpack } from '../src/resume.js';

const NOW = 1.8e12,
  drive = {
    begun: 'station',
    from: 'station',
    time: 222.25,
    dist: 1834.5,
    top: 61.25,
    x: 120.5,
    z: -33.25,
    psi: 1.25,
    sky: 'night',
    weather: 'rain',
    street: 'Nordallee',
    beat: { time: 300, from: 'porta' },
    shown: false,
    day: null,
    taxi: null,
  },
  text = (change = {}, at = NOW) => pack({ ...drive, ...change }, at),
  broken = (change) => JSON.stringify({ ...JSON.parse(text()), ...change });

test('saved drive: comes back as it was', () => {
  const { v, at, ...back } = unpack(text(), NOW + 1000);
  assert.deepEqual(back, drive);
  assert.equal(at, NOW);
  assert.ok(v);
  assert.equal(unpack(text(), NOW + 6 * 864e5).time, drive.time); // closing the page neither adds nor takes time
});
test('saved drive: one without a time stays without, and a heading after many turns is fine', () => {
  assert.equal(unpack(text({ from: null, beat: null }), NOW).from, null);
  assert.ok(Math.abs(unpack(text({ psi: 1.25 + 20 * Math.PI }), NOW).psi - 1.25) < 1e-3);
});
test('saved drive: no time to beat is no harm', () => {
  for (const beat of [null, undefined, false]) assert.equal(unpack(text({ beat }), NOW).beat, null);
});
test('saved drive: old, short, broken and future ones are none', () => {
  assert.equal(unpack(text(), NOW + 8 * 864e5), null);
  assert.equal(unpack(text({}, NOW + 864e5), NOW), null);
  assert.equal(unpack(text({ time: 9 }), NOW), null);
  for (const bad of [null, '', '{', 'null', '[]', '{"v":1}', text().slice(0, 90)]) assert.equal(unpack(bad, NOW), null);
  for (const change of [
    { v: 2 },
    { begun: 'moon' },
    { begun: null },
    { from: 'toString' },
    { x: null },
    { z: '12' },
    { psi: 1e9 },
    { sky: 'green' },
    { weather: 7 },
    { street: {} },
    { beat: {} },
    { beat: 5 },
    { day: '2999-01-01' },
    { day: 7 },
    { taxi: { n: 1 } },
    { time: -5 },
  ])
    assert.equal(unpack(broken(change), NOW), null, JSON.stringify(change));
});
test('saved drive: small, and no trouble without storage', () => {
  assert.ok(text({ street: 'ß'.repeat(500) }).length < 1000);
  const none = new SavedDrive(null);
  none.save(drive);
  assert.equal(none.load(), null);
  none.forget();
  const all = {},
    s = new SavedDrive({
      getItem: (k) => all[k] ?? null,
      setItem: (k, v) => (all[k] = v),
      removeItem: (k) => delete all[k],
    });
  s.save({ ...drive, time: 5 });
  assert.equal(s.load(), null);
  s.save(drive);
  assert.equal(s.load().street, 'Nordallee');
  s.forget();
  assert.equal(s.load(), null);
});
