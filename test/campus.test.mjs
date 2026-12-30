// The university: car parks one can use, and the way there without gaps.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Area } from '../src/area.js';
import { SIGN, UNI_SPAWN, bays } from '../src/campus-plan.js';
import { onCampus, uphill } from '../src/places.js';
import { inside } from '../src/util.js';

const map = JSON.parse(readFileSync(new URL('../public/data/map.json', import.meta.url))),
  play = new Area(map.bounds);

test('bays lie inside their car park, and lanes stay free between the rows', () => {
  const park = [
      [0, 0],
      [90, 0],
      [90, 50],
      [0, 50],
    ],
    all = bays(park);
  assert.ok(all.length > 100);
  for (const b of all) assert.ok(inside(park, b.x, b.z));
  // from one end to the other there is a lane of at least 6 m beside every row
  const rows = [...new Set(all.map((b) => Math.round(b.z * 10) / 10))].sort((a, b) => a - b),
    lanes = rows.slice(1).map((z, i) => z - rows[i] - 5);
  assert.equal(lanes.filter((l) => l > 6).length, rows.length / 2);
  assert.deepEqual(bays(park.map(([x, z]) => [x, z / 10])), []);
});
test('the road from the city to the campus is one connected, open way', () => {
  const next = new Map();
  for (const r of map.roads) {
    if (!r.nd) continue;
    r.nd.forEach((n, i) => {
      for (const [a, b] of r.o
        ? [[i - 1, i]]
        : [
            [i - 1, i],
            [i, i - 1],
          ])
        if (r.nd[a] && r.nd[b] && play.has(...r.p[a], 9) && play.has(...r.p[b], 9))
          (next.get(r.nd[a]) ?? next.set(r.nd[a], []).get(r.nd[a])).push(r.nd[b]);
    });
  }
  const at = (x, z) => {
      let best = [Infinity];
      for (const r of map.roads)
        r.nd?.forEach((n, i) => {
          const d = Math.hypot(r.p[i][0] - x, r.p[i][1] - z);
          if (d < best[0] && next.has(n)) best = [d, n];
        });
      return best[1];
    },
    reach = (from, to) => {
      const seen = new Set([from]);
      for (const n of seen) for (const k of next.get(n) ?? []) seen.add(k);
      return seen.has(to);
    },
    [city, uni] = [at(30, 60), at(...UNI_SPAWN)];
  assert.ok(reach(city, uni), 'up the hill');
  assert.ok(reach(uni, city), 'and back');
});
test('the start and the sign are on the campus', () => {
  assert.ok(onCampus(...UNI_SPAWN) && play.has(...UNI_SPAWN, 12));
  assert.ok(onCampus(...SIGN));
  assert.ok(!uphill(0, 0) && !uphill(552, 285));
});
test('the Forum in front of the Mensa is level', () => {
  const b = gunzipSync(readFileSync(new URL('../public/data/terrain.bin', import.meta.url))),
    [n, x0, z0, S, w, h] = [0, 1, 2, 3, 4, 5].map((i) => b.readFloatLE(i * 4)),
    g = new Float32Array(w * h);
  for (let i = 0, last = 0; i < g.length; i++) g[i] = (last += b.readInt16LE(4 + n * 20 + i * 2)) / 100;
  for (let z = 1226; z < 1268; z += 6)
    for (let x = 1662; x < 1684; x += 6) {
      const y = g[Math.round((z - z0) / S) * w + Math.round((x - x0) / S)];
      assert.ok(Math.abs(y - 77.05) < 0.5, `${x}, ${z}: ${y}`);
    }
});
test('nobody can drive off the finished map', () => {
  const [x0, z0, x1, z1] = map.extent,
    model = new Area(map.outline[0]);
  for (let x = x0 - 200; x < x1 + 200; x += 6)
    for (let z = z0 - 200; z < z1 + 200; z += 6) {
      if (!play.has(x, z, 9)) continue;
      const room = Math.min(x - x0, x1 - x, z - z0, z1 - z, model.dist(x, z));
      assert.ok(room > 30, `${x}, ${z}: only ${room.toFixed(0)} m to the end of the map`);
    }
});
