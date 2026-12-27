// Every shop of the map gets its real name, on its own house.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inside } from '../src/util.js';
import { placeSigns, short } from '../src/signs.js';

const map = JSON.parse(fs.readFileSync(new URL('../public/data/map.json', import.meta.url))),
  polys = Object.entries({ road: 1, ped: 2, walk: 3, rest: 5 }).flatMap(([k, v]) =>
    map.ground[k].map((rings) => {
      const r = rings.map((q) => Array.from({ length: q.length / 2 }, (_, i) => [q[i * 2], q[i * 2 + 1]])),
        x = r[0].map((q) => q[0]),
        z = r[0].map((q) => q[1]);
      return { v, r, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) };
    }),
  ),
  surf = (x, z) =>
    polys.find(
      (p) =>
        x >= p.x0 &&
        x <= p.x1 &&
        z >= p.z0 &&
        z <= p.z1 &&
        inside(p.r[0], x, z) &&
        !p.r.slice(1).some((h) => inside(h, x, z)),
    )?.v ?? 0,
  { signs, missing } = placeSigns(map.buildings, map.pois, surf, (n) => (Math.min(488, n.length * 20) + 34) / 86);

test('nearly every shop has its sign', () => {
  console.log(`${signs.length} signs, without a place: ${missing.join(', ') || 'none'}`);
  assert.ok(missing.length < map.pois.length * 0.03, missing.join(', '));
});

test('a shop inside a house is written on that house', () => {
  const wrong = signs.filter(
    (s) =>
      map.buildings.some((b) => !b.mn && !b.own && inside(b.p, ...s.p)) && // its house can carry a sign
      !inside(s.b.p, ...s.p),
  );
  console.log(
    `on a neighbour, because the own house has no street front: ${wrong.map((s) => s.n).join(', ') || 'none'}`,
  );
  assert.ok(wrong.length < signs.length * 0.03);
});

test('signs on one wall do not overlap', () => {
  const walls = new Map();
  for (const s of signs) {
    const k = [s.a, s.c, s.row].join();
    for (const o of walls.get(k) ?? []) assert.ok(Math.abs(o.s - s.s) >= (o.w + s.w) / 2, `${o.n} and ${s.n}`);
    walls.set(k, [...(walls.get(k) ?? []), s]);
  }
});

test('names are the real ones', () => {
  const real = new Set(map.pois.map((p) => short(p.n)));
  for (const s of signs) assert.ok(real.has(s.n), s.n);
  assert.equal(short('Sparkasse Trier - Filiale Viehmarkt (24h ATM)'), 'Sparkasse Trier');
  for (const f of map.furniture) if (f.k === 'stop') assert.ok(f.n, 'every bus stop has a name');
});
