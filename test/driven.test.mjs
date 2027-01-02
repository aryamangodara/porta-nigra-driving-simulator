import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cutStreets, Driven } from '../src/driven.js';
import { streetNames, things } from '../src/city-map.js';
import { SIGHTS } from '../src/sights.js';
import { bayOnMap } from '../src/arrival.js';

const store = (all = {}) => ({ all, getItem: (k) => all[k] ?? null, setItem: (k, v) => (all[k] = v) }),
  // one street along x with a bend, one that crosses it, a footpath and a car park
  town = {
    bounds: [-500, -500, 500, 500],
    roads: [
      { k: 'residential', n: 'Langstraße', nd: [1, 2, 3], p: [[-100, 0], [60, 0], [100, 30]] }, // prettier-ignore
      { k: 'residential', n: 'Querstraße', nd: [4, 5], p: [[0, -100], [0, 100]] }, // prettier-ignore
      { k: 'ped', n: 'Gasse', p: [[0, 200], [100, 200]] }, // prettier-ignore
      { k: 'service', nd: [6, 7], p: [[0, 300], [100, 300]] }, // prettier-ignore
    ],
  },
  pieces = cutStreets(town),
  drive = (d, from, to, psi) => {
    for (let t = 0; t <= 1; t += 0.01)
      d.update({ x: from[0] + (to[0] - from[0]) * t, z: from[1] + (to[1] - from[1]) * t, psi });
  };

test('driven streets: only those for cars, cut into short pieces that keep the length', () => {
  const L = pieces.reduce((a, q) => a + q.L, 0);
  assert.ok(Math.abs(L - (160 + 50 + 200)) < 9, `${L} m`); // a rest of up to 4 m may be left out
  assert.ok(pieces.every((q) => q.L <= 25.001));
});
test('driven streets: driving along marks them, crossing does not', () => {
  const d = new Driven(pieces, null);
  assert.equal(d.share, 0);
  drive(d, [0, -100], [0, 100], Math.PI / 2);
  const cross = d.share;
  assert.ok(Math.abs(cross - 200 / d.total) < 0.01, `${cross}`);
  drive(d, [0, 100], [0, -100], -Math.PI / 2); // back again: nothing new
  assert.equal(d.share, cross);
  drive(d, [-100, 5], [60, 5], 0); // beside the middle
  assert.ok(d.share > cross + 0.3);
  drive(d, [60, 12], [100, 42], 0.64); // on the pavement: too far away
  assert.ok(d.share < 0.95);
});
test('driven streets: saved and loaded, anew after the streets have changed', () => {
  const s = store(),
    d = new Driven(pieces, s);
  drive(d, [0, -100], [0, 100], Math.PI / 2);
  d.save();
  assert.equal(new Driven(pieces, s).share, d.share);
  assert.equal(new Driven(pieces.slice(1), s).share, 0);
  for (const bad of ['{', 'null', '{"v":1}', '{"v":2,"done":"AAAA"}', s.all.driven.replace('"done":"', '"done":"*')])
    assert.equal(new Driven(pieces, store({ driven: bad })).share, 0, bad);
  const off = new Driven(pieces, null);
  drive(off, [0, -100], [0, 100], Math.PI / 2);
  off.save(); // storage switched off: no error
  assert.ok(off.share > 0);
});

const map = JSON.parse(readFileSync(new URL('../public/data/map.json', import.meta.url), 'utf8'));
test('driven streets: the real town fits into one small line of text', () => {
  const real = cutStreets(map),
    s = store(),
    d = new Driven(real, s);
  assert.ok(real.length > 500, `${real.length} pieces`);
  d.saved = false;
  d.save();
  assert.ok(s.all.driven.length < 1000, `${s.all.driven.length} characters`);
});
test('city map: every sight lies on it, and every street has one name', () => {
  const [x0, z0, x1, z1] = map.extent,
    names = streetNames(map);
  for (const q of SIGHTS) for (const [x, z] of q.at) assert.ok(x > x0 && x < x1 && z > z0 && z < z1, q.name);
  assert.equal(new Set(names.map((q) => q.name)).size, names.length);
  assert.ok(names.length > 40 && names.every((q) => Math.cos(q.turn) > -1e-9), 'never upside down');
});
test('city map: nothing on it says where the drive ends until the parking sign may be seen', () => {
  const names = streetNames(map);
  for (const [x, z] of [
    [0, 0],
    [528, 272],
    [1900, 1252],
  ]) /* prettier-ignore */ {
    const what = (sign) => things({ car: { x, z, psi: 0 }, found: new Set(), marker: [5, 5], sign, streets: names }),
      hidden = what(bayOnMap(x, z) ? [1, 2] : null);
    assert.equal(bayOnMap(x, z), false);
    assert.equal(hidden.filter((q) => q.what === 'finish').length, 0);
    assert.deepEqual(
      what([1, 2]).filter((q) => q.what !== 'finish'),
      hidden,
      'the sign is the only difference',
    );
  }
});
