import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Arrival, BAY, bayOnMap, challenge, clock, guide, inBay, record, shareUrl } from '../src/arrival.js';
import { BRIDGE_SPAWN, KORN_SPAWN, KRAHNEN, WEST_SPAWN, ZOLLKRAN } from '../src/places.js';
const at = (dx, dz, psi = BAY.psi, speed = 0) => ({ x: BAY.x + dx, z: BAY.z + dz, psi, speed });

test('parking: forwards, backwards and a little askew all count', () => {
  for (const c of [at(0, 0), at(0, 0, BAY.psi + Math.PI), at(0.4, 0.3), at(0, 0, BAY.psi + 0.12)])
    assert.ok(inBay(c, BAY));
});
test('parking: across, half out or beside the space does not count', () => {
  for (const c of [at(0, 0, BAY.psi + Math.PI / 2), at(-2, 0), at(0, 1.6), at(0, 0, BAY.psi + 0.6)])
    assert.ok(!inBay(c, BAY));
});
test('parking: the drive ends once, and only when the car stands still', () => {
  const a = new Arrival();
  let ends = 0;
  const run = (c, s) => {
    for (let t = 0; t < s; t += 1 / 60) ends += a.update(1 / 60, c);
  };
  run(at(-300, 0, 0, 10), 60);
  run(at(0, 0, 0, 3), 2); // rolling through
  assert.equal(ends, 0);
  run(at(0, 0), 0.5);
  assert.equal(ends, 0);
  run(at(0, 0), 5);
  assert.equal(ends, 1);
  assert.ok(Math.abs(a.time - 63) < 0.5 && Math.abs(a.dist - 606) < 2 && a.top === 10);
  run(at(-60, 0, 0, 5), 1); // driven on and come back
  run(at(0, 0), 2);
  assert.equal(ends, 2);
});
test('timed run: jumping to a sight or driving on after the finish makes it a free drive', () => {
  const a = new Arrival();
  a.start('dom');
  assert.equal(a.from, 'dom');
  a.free();
  assert.equal(a.from, null);
  a.start('porta');
  for (let t = 0; t < 2; t += 1 / 60) a.update(1 / 60, at(0, 0));
  assert.ok(a.done);
  a.free(); // the finished run keeps its time
  assert.equal(a.from, 'porta');
  a.update(1 / 60, at(-60, 0, 0, 5));
  assert.equal(a.from, null);
});
test('timed run: every starting place keeps its own best time', () => {
  const kept = new Map(),
    store = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.deepEqual(record('porta', 300, store), { best: 300, before: null, isNew: true });
  assert.deepEqual(record('dom', 200, store), { best: 200, before: null, isNew: true });
  assert.deepEqual(record('porta', 320, store), { best: 300, before: 300, isNew: false });
  assert.deepEqual(record('porta', 280, store), { best: 280, before: 300, isNew: true });
  assert.equal(record('dom', 250, store).best, 200);
  kept.set('best-times', 'not JSON');
  assert.equal(record('porta', 90, store).best, 90);
  assert.equal(record('porta', 90, undefined).isNew, true); // storage switched off
});
test('challenge links: the time to beat survives the way through a link', () => {
  const game = 'https://example.org/game/';
  assert.equal(shareUrl(game, { time: 222.9, from: 'dom' }, 'whatsapp'), `${game}?beat=3:42&start=dom&from=whatsapp`);
  assert.equal(shareUrl(game, { time: 222.9, from: null }, 'x'), `${game}?from=x`); // a free drive has no time
  assert.equal(shareUrl(game, { time: 90, from: null }), game);
  assert.deepEqual(challenge(new URL(shareUrl(game, { time: 222.9, from: 'dom' })).search), { time: 222, from: 'dom' });
  assert.deepEqual(challenge('?beat=4:00&start=uni'), { time: 240, from: 'uni' });
  assert.deepEqual(challenge('?beat=12%3A05'), { time: 725, from: 'porta' });
  assert.deepEqual(challenge('?beat=1:00&start=toString'), { time: 60, from: 'porta' });
  for (const s of ['', '?beat=', '?beat=0:00', '?beat=3:77', '?beat=abc', '?beat=<b>1:00'])
    assert.equal(challenge(s), null, s);
});
test('parking: times read like a clock', () => {
  assert.equal(clock(754.9), '12:34');
  assert.equal(clock(5), '0:05');
});
test('parking help: leads the car in from wherever it was turned towards the space', () => {
  for (const dx of [-12, -9.5])
    for (const dz of [-2, 0, 2.5])
      for (const psi of [-0.5, 0, 0.5]) {
        const c = at(dx, dz, BAY.psi + psi, 5),
          a = new Arrival();
        let done = false;
        for (let i = 0; i < 60 * 30 && !done; i++) {
          const h = guide(c, BAY);
          assert.ok(h, `help stays on (${dx} ${dz} ${psi}) at ${(c.x - BAY.x).toFixed(1)} ${(c.z - BAY.z).toFixed(1)}`);
          c.speed = Math.max(0, c.speed + (h.throttle * 4 - h.brake * 7 - h.handbrake * 5 - 0.1) / 60);
          c.psi += ((c.speed * Math.tan(h.steer * 0.5)) / 2.69) * (1 / 60);
          c.x += (Math.cos(c.psi) * c.speed) / 60;
          c.z += (Math.sin(c.psi) * c.speed) / 60;
          done = a.update(1 / 60, c);
        }
        assert.ok(done, `parked (${dx} ${dz} ${psi})`);
      }
});
test('parking help: leaves everybody alone who only drives past', () => {
  for (const psi of [Math.PI / 2, -Math.PI / 2, Math.PI]) assert.equal(guide(at(-10, 0, BAY.psi + psi, 10), BAY), null);
  assert.equal(guide(at(-60, 0), BAY), null);
});
test('parking on map: hidden in central Trier, visible from Römerbrücke and Trier-West', () => {
  for (const p of [[0, 0], [-200, 326], [552, 285], KORN_SPAWN, BRIDGE_SPAWN, ZOLLKRAN, KRAHNEN])
    assert.equal(bayOnMap(p[0], p[1]), false, `hidden at ${p[0]}, ${p[1]}`);
  for (const p of [[-1165, 871], [-1257, 863], [-1350, 855], [BAY.x, BAY.z], WEST_SPAWN])
    assert.equal(bayOnMap(p[0], p[1]), true, `visible at ${p[0]}, ${p[1]}`);
});
test('start screen: Porta Nigra, university, Hauptbahnhof, taxi and the drive of the day', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.deepEqual(
    [...page.matchAll(/<button id="(start[a-z-]*)"/g)].map((m) => m[1]),
    ['start', 'start-uni', 'start-hbf', 'start-taxi', 'start-day'],
  );
  // times from the cathedral that were shared before keep their place
  assert.deepEqual(challenge('?beat=3:42&start=dom'), { time: 222, from: 'dom' });
});
