// Real ground heights for the game: node tools/build-terrain.mjs <dir with decoded z16 tiles as ppm> public/data/map.json public/data/terrain.bin
// Tiles: https://tiles.mapterhorn.com/{z}/{x}/{y}.webp (terrarium encoding), built from (c) GeoBasis-DE / LVermGeoRP, dl-de/by-2-0.
// Output, packed with gzip: Float32 [number of grids], then [x0, z0, step, w, h] for each: the map itself and the ground
// below each bridge. Then Int16 centimetres relative to the floor of the Porta Nigra, each as the step from the last one.
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { inside } from '../src/util.js';
import { condensedHeight } from './condense.mjs';
import { BALCONY, DECKS, LEVEL, PIERS, SHRINE, UNDER, deckBox, deckFrame } from '../src/places.js';
const [dir, mapFile, outFile] = process.argv.slice(2),
  map = JSON.parse(fs.readFileSync(mapFile)),
  LA = 49.759657,
  LO = 6.644012,
  N = 2 ** 16,
  tiles = new Map();
let W = 512;
const missing = new Set();
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.ppm'))) {
  const d = fs.readFileSync(`${dir}/${f}`),
    m = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(d.subarray(0, 40).toString('latin1')),
    [, x, y] = f.match(/_(\d+)_(\d+)/);
  W = +m[1];
  tiles.set(`${x}/${y}`, d.subarray(m[0].length));
}
const px = (i, j) => {
  const t = tiles.get(`${Math.floor(i / W)}/${Math.floor(j / W)}`);
  if (!t) {
    missing.add(`${Math.floor(i / W)}/${Math.floor(j / W)}`);
    return NaN;
  }
  const k = ((j % W) * W + (i % W)) * 3;
  return t[k] * 256 + t[k + 1] + t[k + 2] / 256 - 32768;
};
const raw = (x, z) => {
  const la = ((LA - z / 111200) * Math.PI) / 180,
    lo = LO + x / (111320 * Math.cos((LA * Math.PI) / 180)),
    u = ((lo + 180) / 360) * N * W - 0.5,
    v = ((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2) * N * W - 0.5,
    i = Math.floor(u),
    j = Math.floor(v),
    a = u - i,
    b = v - j;
  return (px(i, j) * (1 - a) + px(i + 1, j) * a) * (1 - b) + (px(i, j + 1) * (1 - a) + px(i + 1, j + 1) * a) * b;
};
const ground = condensedHeight(raw);
const [x0, z0, x1, z1] = map.extent,
  S = 2,
  w = (x1 - x0) / S + 1,
  h = (z1 - z0) / S + 1,
  BASE = 134.75;
let g = new Float32Array(w * h);
// only the modelled part counts; further out the edge is repeated, which also packs well
const near = new Uint8Array(w * h);
{
  const ring = map.outline[0],
    R = 14;
  for (let j = 0; j < h; j++) {
    const z = z0 + j * S,
      cuts = [];
    for (let i = 0, k = ring.length - 1; i < ring.length; k = i++)
      if (ring[i][1] > z !== ring[k][1] > z)
        cuts.push(ring[k][0] + ((z - ring[k][1]) * (ring[i][0] - ring[k][0])) / (ring[i][1] - ring[k][1]));
    cuts.sort((a, b) => a - b);
    for (let c = 0; c < cuts.length; c += 2)
      for (let i = Math.max(0, Math.floor((cuts[c] - x0) / S)); i <= Math.min(w - 1, (cuts[c + 1] - x0) / S); i++)
        near[j * w + i] = 1;
  }
  const wide = near.slice();
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (near[j * w + i])
        for (let b = -R; b <= R; b += 7)
          for (let a = -R; a <= R; a += 7)
            if (i + a >= 0 && i + a < w && j + b >= 0 && j + b < h) wide[(j + b) * w + i + a] = 1;
  near.set(wide);
}
for (let j = 0; j < h; j++) {
  let last = null;
  for (let i = 0; i < w; i++)
    if (near[j * w + i]) last = g[j * w + i] = ground(x0 + i * S, z0 + j * S) - BASE;
    else if (last !== null) g[j * w + i] = last;
  for (let i = w - 1, l = 0; i >= 0; i--)
    if (near[j * w + i]) l = g[j * w + i];
    else if (!g[j * w + i]) g[j * w + i] = l;
}
if (missing.size) throw new Error(`missing tiles: ${[...missing].join(' ')}`);
// Along the way up to the university the heights run out smoothly in every direction: the country is fitted to them.
{
  const levels = [{ w, h, v: Float32Array.from(g, (q, i) => (near[i] ? q : 0)), k: Float32Array.from(near) }];
  while (Math.max(levels.at(-1).w, levels.at(-1).h) > 2) {
    const a = levels.at(-1),
      b = { w: (a.w + 1) >> 1, h: (a.h + 1) >> 1 };
    b.v = new Float32Array(b.w * b.h);
    b.k = new Float32Array(b.w * b.h);
    for (let j = 0; j < a.h; j++)
      for (let i = 0; i < a.w; i++) {
        const n = (j >> 1) * b.w + (i >> 1),
          k = a.k[j * a.w + i];
        b.v[n] += a.v[j * a.w + i] * k;
        b.k[n] += k;
      }
    b.v.forEach((q, n) => b.k[n] && ((b.v[n] = q / b.k[n]), (b.k[n] = Math.min(1, b.k[n]))));
    levels.push(b);
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l],
      b = levels[l + 1];
    for (let j = 0; j < a.h; j++)
      for (let i = 0; i < a.w; i++) {
        const n = j * a.w + i;
        if (a.k[n] >= 1) continue;
        const u = Math.min(b.w - 1.001, Math.max(0, i / 2 - 0.25)),
          v = Math.min(b.h - 1.001, Math.max(0, j / 2 - 0.25)),
          p = Math.floor(u),
          q = Math.floor(v),
          at = (x, y) => b.v[Math.min(b.h - 1, y) * b.w + Math.min(b.w - 1, x)],
          s =
            (at(p, q) * (1 - u + p) + at(p + 1, q) * (u - p)) * (1 - v + q) +
            (at(p, q + 1) * (1 - u + p) + at(p + 1, q + 1) * (u - p)) * (v - q);
        a.v[n] = a.v[n] * a.k[n] + s * (1 - a.k[n]);
      }
  }
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (!near[j * w + i] && (x0 + i * S > 760 || z0 + j * S < -200)) g[j * w + i] = levels[0].v[j * w + i];
}
// the new street under the flyover is younger than the laser scan: cut it through the old embankment
const segments = map.roads
  .filter((r) => r.n === 'Über Brücken' && r.k === 'secondary')
  .flatMap((r) => r.p.slice(1).map((b, i) => [r.p[i], b]))
  .concat([[deckFrame(DECKS.flyover).to(30, -16), deckFrame(DECKS.flyover).to(33, 16)]]);
const segDist = ([a, b], x, z) => {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
};
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const x = x0 + i * S,
      z = z0 + j * S;
    if (x > -1455 || x < -1520 || z < 690 || z > 820 || g[j * w + i] < -1.1) continue;
    const d = Math.min(...segments.map((q) => segDist(q, x, z))),
      t = Math.min(1, Math.max(0, (d - 5.5) / 5));
    g[j * w + i] = -1.1 + (g[j * w + i] + 1.1) * t;
  }
// a second height field with the bridges in it
const frames = Object.values(DECKS).map((d) => ({ d, f: deckFrame(d) })),
  withDecks = (src, side) => {
    const o = src.slice();
    for (const { d, f } of frames)
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const [s, t] = f.from(x0 + i * S, z0 + j * S);
          if (s < 0 || s > f.len || Math.abs(t) > d.w / 2 + side) continue;
          o[j * w + i] = d.ha + ((d.hb - d.ha) * s) / f.len;
        }
    return o;
  };
const blur = (src, s) => {
  const R = Math.ceil(s * 2.5),
    k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * s * s))),
    pass = (a, dx, dy) => {
      const o = new Float32Array(a.length);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          let q = 0,
            n = 0;
          for (let t = -R; t <= R; t++) {
            const p = Math.min(w - 1, Math.max(0, i + t * dx)),
              r = Math.min(h - 1, Math.max(0, j + t * dy));
            q += a[r * w + p] * k[t + R];
            n += k[t + R];
          }
          o[j * w + i] = q / n;
        }
      return o;
    };
  return pass(pass(src, 1, 0), 0, 1);
};
const bridged = blur(withDecks(g, 12), 2.6),
  soft = blur(g, 2.6),
  fine = blur(g, 0.7),
  mix = (a, b, t) => a + (b - a) * t,
  step = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const d = Math.hypot(x0 + i * S, z0 + j * S);
    g[j * w + i] = mix(fine[j * w + i], soft[j * w + i], step(45, 75, d));
  } // keep the hollow round the gate crisp, roads smooth
// the bed of the Mosel, with banks that end below the water
const wet = map.water.flatMap(([outer]) => [
    outer.reduce((a, v, i) => (i % 2 ? a.at(-1).push(v) : a.push([v])) && a, []),
  ]),
  xs = wet.flat().map((p) => p[0]),
  [wx0, wx1] = [xs.reduce((a, b) => Math.min(a, b)) - 40, xs.reduce((a, b) => Math.max(a, b)) + 40];
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const x = x0 + i * S,
      z = z0 + j * S,
      k = j * w + i;
    if (x < wx0 || x > wx1 || g[k] > LEVEL + 9) continue;
    const isIn = wet.some((p) => inside(p, x, z)),
      d = Math.min(
        ...wet.map((p) => p.reduce((m, a, q) => Math.min(m, segDist([a, p[(q + 1) % p.length]], x, z)), 1e9)),
      );
    g[k] = isIn
      ? LEVEL - Math.min(1.7, 0.12 + d * 0.34)
      : Math.min(Math.max(g[k], LEVEL + Math.min(d, 9) * 0.13), LEVEL + d * 0.62);
  }
// The scan rounds off the wall along the Johanniterufer: the ground sinks from 9 m before it. Keep the pavement at the
// level of the street up to the wall, and let the bank fall away behind it.
const paved = new Uint8Array(w * h);
{
  const INLAND = 14,
    pieces = map.barriers.filter((b) => b.h === 0.95 && b.p[0][0] < -1135).sort((a, b) => a.p[0][1] - b.p[0][1]),
    // from north to south, without the places where the wall only steps aside
    line = (from, to) =>
      pieces
        .flatMap((b) => b.p)
        .filter((p) => p[1] > from && p[1] < to)
        .reduce((l, p) => {
          const q = l.at(-1);
          if (!q || (p[1] - q[1] > 2.5 && p[1] - q[1] > Math.abs(p[0] - q[0]))) l.push(p);
          return l;
        }, []),
    // ends: over how many metres it fades out beyond the first and the last point.
    // foot(z): where the bank ends, in metres from the wall. The path by the river stays where it is.
    parts = [
      {
        wall: line(660, 870), // the old crane further north stands on the lower quay
        ends: [12, 3],
        foot: (z) => Math.min(mix(5.5, 9, step(785, 800, z)), mix(9, 4.5, step(845, 862, z))),
      },
      { wall: line(870, 1100), ends: [3, 12], foot: (z) => mix(4, 9, step(888, 908, z)) },
    ],
    old = g.slice(),
    was = (x, z) => {
      const u = (x - x0) / S,
        v = (z - z0) / S,
        i = Math.floor(u),
        j = Math.floor(v),
        k = j * w + i;
      return mix(mix(old[k], old[k + 1], u - i), mix(old[k + w], old[k + w + 1], u - i), v - j);
    };
  for (const { wall, ends, foot } of parts) {
    if (wall.length < 4) throw new Error('the wall along the Johanniterufer is missing');
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = x0 + i * S,
          z = z0 + j * S,
          k = j * w + i;
        if (x < -1190 || x > -1125 || z < wall[0][1] - 14 || z > wall.at(-1)[1] + 14) continue;
        let best = null;
        for (let q = 1; q < wall.length; q++) {
          const [a, b] = [wall[q - 1], wall[q]],
            L = Math.hypot(b[0] - a[0], b[1] - a[1]),
            [dx, dz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
            run = (x - a[0]) * dx + (z - a[1]) * dz,
            t = Math.min(L, Math.max(0, run)),
            p = [a[0] + dx * t, a[1] + dz * t],
            d = Math.hypot(x - p[0], z - p[1]);
          if (best && best.d <= d) continue;
          // town: metres from the wall towards the street, negative behind it; past: beyond an end of the wall
          best = {
            d,
            past: q === 1 && run < 0 ? -run / ends[0] : q === wall.length - 1 && run > L ? (run - L) / ends[1] : 0,
            town: Math.sign((x - a[0]) * dz - (z - a[1]) * dx) * d,
            street: [p[0] + dz * INLAND, p[1] - dx * INLAND],
          };
        }
        if (best.town > INLAND || best.town < -9) continue;
        const level = Math.max(old[k], was(...best.street)),
          e = foot(z);
        g[k] = mix(level, old[k], Math.max(step(Math.min(2.2, e / 2), e, -best.town), step(0, 1, best.past)));
        paved[k] = +(best.town > -2.9 && best.past < 1);
      }
  }
}
// what lies below the bridges, before their roads go on top
const under = frames.map(({ d }) => {
  const b = deckBox(d, UNDER + 3, 3),
    bx = Math.floor(Math.min(...b.map((p) => p[0])) / S) * S,
    bz = Math.floor(Math.min(...b.map((p) => p[1])) / S) * S,
    bw = Math.ceil((Math.max(...b.map((p) => p[0])) - bx) / S) + 1,
    bh = Math.ceil((Math.max(...b.map((p) => p[1])) - bz) / S) + 1,
    q = new Float32Array(bw * bh);
  for (let j = 0; j < bh; j++)
    for (let i = 0; i < bw; i++) q[j * bw + i] = g[((bz - z0) / S + j) * w + (bx - x0) / S + i];
  return { head: [bx, bz, S, bw, bh], g: q };
});
for (const { d, f } of frames)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const [s, t] = f.from(x0 + i * S, z0 + j * S),
        out = Math.max(-s, s - f.len, 0),
        // level a little further out where the balcony hangs over the river
        balcony = d === DECKS.roman && t < 0 && Math.abs(s - PIERS[SHRINE]) < BALCONY.half + 5,
        across = Math.abs(t) - d.w / 2 - (balcony ? 3 : 0);
      if (out > 22 || across > 6) continue;
      const k = j * w + i,
        on = 1 - step(2.6, 6, across),
        road = out ? (paved[k] ? Math.max(bridged[k], g[k]) : bridged[k]) : d.ha + ((d.hb - d.ha) * s) / f.len;
      g[k] = mix(g[k], out ? mix(road, g[k], step(8, 22, out)) : road, on);
    }
// level pads under the hand-built landmarks
const c = Math.cos((33.1 * Math.PI) / 180),
  s = Math.sin((33.1 * Math.PI) / 180),
  gate = [
    [-19.5, -11],
    [17, -11],
    [25.5, -4],
    [25.5, 6],
    [17, 10.5],
    [-19.5, 10.5],
  ].map(([u, v]) => [u * c - v * s, u * s + v * c]);
const dist = (p, x, z) => {
  if (inside(p, x, z)) return 0;
  let m = 1e9;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z));
  });
  return m;
};
const at = (x, z) => g[Math.round((z - z0) / S) * w + Math.round((x - x0) / S)],
  pads = [[gate, 0, 2.5]];
for (const [p, f] of [[map.station, 5], ...map.buildings.filter((b) => b.own === 1).map((b) => [b.p, 6])]) {
  const v = p.map((q) => at(...q)).sort((a, b) => a - b);
  pads.push([p, v[Math.floor(v.length * 0.25)], f]);
}
// the Forum of the university is a deck; the laser scan shows a mound there, so it is levelled between its two roads
{
  const rings = map.ground.ped.map(([q]) => Array.from({ length: q.length / 2 }, (_, i) => [q[i * 2], q[i * 2 + 1]])),
    forum = rings.find((q) => inside(q, 1675, 1245));
  if (!forum) throw new Error('the Forum of the university is missing');
  for (let j = Math.floor((1186 - z0) / S); j < (1306 - z0) / S; j++)
    for (let i = Math.floor((1626 - x0) / S); i < (1730 - x0) / S; i++) {
      const [x, z] = [x0 + i * S, z0 + j * S],
        k = j * w + i,
        ends = step(1190, 1222, z) * (1 - step(1272, 1304, z));
      g[k] = mix(g[k], 77.05, ends * 0.92 * (1 - step(1, 17, dist(forum, x, z))));
    }
}
// ponds up on the hill: a hollow below the lowest place of the bank, which the game fills with water
for (const p of map.ponds) {
  const level = Math.min(...p.map((q) => at(...q))),
    xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1]);
  for (let j = Math.floor((Math.min(...zs) - 6 - z0) / S); j < (Math.max(...zs) + 6 - z0) / S; j++)
    for (let i = Math.floor((Math.min(...xs) - 6 - x0) / S); i < (Math.max(...xs) + 6 - x0) / S; i++) {
      const d = dist(p, x0 + i * S, z0 + j * S),
        k = j * w + i;
      g[k] = d <= 0.2 ? level - 0.6 : Math.min(g[k], mix(level + 0.05, g[k], step(0.2, 5, d)));
    }
}
const g0 = g.slice();
for (const [p, v, f] of pads) {
  const xs = p.map((q) => q[0]),
    zs = p.map((q) => q[1]);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + i * S,
        z = z0 + j * S;
      if (
        x < Math.min(...xs) - f - 3 ||
        x > Math.max(...xs) + f + 3 ||
        z < Math.min(...zs) - f - 3 ||
        z > Math.max(...zs) + f + 3
      )
        continue;
      const d = dist(p, x, z);
      g[j * w + i] = mix(v, g[j * w + i], step(2.2, 2.2 + f, d));
    }
  console.log('pad', p[0], v.toFixed(2));
}
const grids = [{ head: [x0, z0, S, w, h], g }, ...under],
  out = Buffer.alloc(4 + grids.length * 20 + grids.reduce((n, q) => n + q.g.length * 2, 0));
out.writeFloatLE(grids.length, 0);
let at0 = 4;
for (const { head } of grids) for (const v of head) at0 = out.writeFloatLE(v, at0);
for (const { g } of grids) {
  let last = 0;
  g.forEach((v) => {
    const q = Math.round(v * 100);
    at0 = out.writeInt16LE(q - last, at0);
    last = q;
  });
}
const packed = gzipSync(out, { level: 9 });
fs.writeFileSync(outFile, packed);
let lo = 1e9,
  hi = -1e9;
for (const v of g) {
  lo = Math.min(lo, v);
  hi = Math.max(hi, v);
}
console.log(`${w} x ${h}, ${lo.toFixed(1)} to ${hi.toFixed(1)} m,`, out.length, 'bytes, packed', packed.length);
