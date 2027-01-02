import test from 'node:test';
import assert from 'node:assert/strict';
import { BAY } from '../src/arrival.js';
import {
  Daily,
  dayLink,
  dayUrl,
  driveOf,
  faults,
  find,
  GOALS,
  playable,
  to,
  today,
  untilTomorrow,
} from '../src/goals.js';
import { LANGS } from '../src/lang.js';

const day = (n) => new Date(Date.UTC(2027, 0, 2 + n)).toISOString().slice(0, 10),
  store = (all = {}) => ({ all, getItem: (k) => all[k] ?? null, setItem: (k, v) => (all[k] = v) }),
  START = { porta: [-16, 30], uni: [1900, 1252], station: [528, 272] };

test('goals: at least twenty different places, each with its phrases in every language', () => {
  assert.ok(GOALS.length >= 20);
  assert.equal(new Set(GOALS.map((g) => g.id)).size, GOALS.length);
  for (const g of GOALS) {
    assert.ok(Math.hypot(g.bay.x - BAY.x, g.bay.z - BAY.z) > 250, g.name);
    for (const [code, [, words]] of Object.entries(LANGS))
      if (code !== 'en') for (const s of [to(g), find(g)]) assert.ok(words[s], `${code}: ${s}`); // prettier-ignore
  }
});
test('drive of the day: the same for everybody, no place twice in ten days, always 600 m', () => {
  const list = Array.from({ length: 400 }, (_, i) => driveOf(day(i)));
  list.forEach((d, i) => {
    assert.equal(d.day, day(i));
    for (let k = Math.max(0, i - 10); k < i; k++) assert.notEqual(list[k].goal, d.goal, d.day);
    assert.ok(Math.hypot(START[d.from][0] - d.goal.bay.x, START[d.from][1] - d.goal.bay.z) >= 600, d.day);
  });
  assert.equal(new Set(list.map((d) => d.goal)).size, GOALS.length, 'every place comes up');
  assert.equal(new Set(list.map((d) => d.from)).size, 3);
});
test('drive of the day: the rule has not been changed by accident', () => {
  const five = ['2027-01-03', '2027-02-14', '2027-07-01', '2027-12-24', '2028-02-29'].map((d) => {
    const { from, goal } = driveOf(d);
    return `${d} ${from} ${goal.id}`;
  });
  assert.deepEqual(five, [
    '2027-01-03 uni mpg',
    '2027-02-14 porta marx',
    '2027-07-01 uni liebfrauen',
    '2027-12-24 station koenig',
    '2028-02-29 uni mpg',
  ]);
});
test('drive of the day: the date and midnight are those of Trier', () => {
  assert.equal(today(new Date('2027-01-02T22:59:59Z')), '2027-01-02');
  assert.equal(today(new Date('2027-01-02T23:00:00Z')), '2027-01-03');
  assert.equal(today(new Date('2027-07-01T22:00:00Z')), '2027-07-02');
  assert.equal(untilTomorrow(new Date('2027-01-02T22:00:00Z')), 3600);
  assert.equal(untilTomorrow(new Date('2027-03-27T23:00:00Z')), 23 * 3600, 'the clocks go forward');
  assert.equal(untilTomorrow(new Date('2027-10-30T22:00:00Z')), 25 * 3600, 'the clocks go back');
});
test('drive of the day: links', () => {
  const now = new Date('2027-03-10T12:00:00Z'),
    link = (q) => dayLink(q, now);
  assert.equal(link('?beat=3:42'), null);
  assert.deepEqual(link('?day=2027-03-10&beat=2:41'), { day: '2027-03-10', beat: 161 });
  assert.deepEqual(link('?day=2027-01-05'), { day: '2027-01-05', beat: null });
  for (const bad of ['2027-03-11', '2026-05-01', '2027-02-30', '2027-3-1', 'x', ''])
    assert.deepEqual(link(`?day=${bad}&beat=2:41`), { day: '2027-03-10', beat: null }, bad);
  assert.deepEqual(link('?day=2027-03-01&beat=0:00'), { day: '2027-03-01', beat: null });
  assert.equal(dayUrl('https://x/', '2027-03-10', 161.9, 'copy'), 'https://x/?day=2027-03-10&beat=2:41&from=copy');
  assert.ok(playable('2027-03-10', now) && !playable(20270310, now));
});
test('drive of the day: days in a row', () => {
  const s = store(),
    d = new Daily(s);
  assert.equal(d.inRow('2027-03-27'), 0);
  d.finish('2027-03-27', 100, true);
  d.finish('2027-03-27', 90, true);
  assert.equal(d.inRow('2027-03-27'), 1, 'the same day counts once');
  d.finish('2027-03-28', 100, true); // the clocks go forward
  d.finish('2027-03-29', 100, true);
  assert.equal(d.inRow('2027-03-30'), 3, 'today is not over yet');
  d.finish('2027-03-20', 100, false);
  assert.equal(new Daily(s).inRow('2027-03-29'), 3, 'an old drive changes nothing');
  assert.equal(d.inRow('2027-03-31'), 0, 'a gap ends it');
  d.finish('2027-03-31', 100, true);
  assert.equal(d.inRow('2027-03-31'), 1);
});
test('drive of the day: best times, for sixty days, and no harm from broken storage', () => {
  const s = store(),
    d = new Daily(s);
  assert.deepEqual(d.finish('2027-03-01', 100, true), { best: 100, before: null, isNew: true });
  assert.deepEqual(d.finish('2027-03-01', 120, true), { best: 100, before: 100, isNew: false });
  assert.deepEqual(d.finish('2027-03-01', 80, true), { best: 80, before: 100, isNew: true });
  for (let i = 0; i < 80; i++) d.finish(day(i), 50 + i, false);
  assert.equal(Object.keys(new Daily(s).best).length, 60);
  for (const bad of [
    '{',
    'null',
    '{"v":1,"last":5,"streak":"x","best":{"a":1,"2027-02-02":-4}}',
    '{"v":9,"streak":4}',
  ]) {
    const q = new Daily(store({ daily: bad }));
    assert.deepEqual([q.last, q.streak, q.best], [null, 0, {}], bad);
  }
  assert.equal(new Daily(null).finish('2027-03-01', 9, true).isNew, true);
});
test('spaces: the check finds what is wrong', () => {
  const world = { surf: () => 2, height: () => 0, wall: () => false, lane: () => 9, inside: () => true },
    bay = { x: 0, z: 0, psi: 0, L: 5.6, W: 2.8 };
  assert.deepEqual(faults(bay, world), []);
  assert.match(faults(bay, { ...world, wall: (x) => x < -6 }).join(), /way in/);
  assert.match(faults(bay, { ...world, height: (x) => x * 0.1 }).join(), /slopes/);
  assert.match(faults(bay, { ...world, surf: (x) => (x > 1 ? 3 : 1) }).join(), /kerb/);
  assert.match(faults(bay, { ...world, lane: () => 0 }).join(), /traffic/);
});
