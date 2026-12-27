// Real ground heights for the game: node tools/build-terrain.mjs <dir with decoded z16 tiles as ppm> public/data/map.json public/data/terrain.bin
// Tiles: https://tiles.mapterhorn.com/{z}/{x}/{y}.webp (terrarium encoding), built from (c) GeoBasis-DE / LVermGeoRP, dl-de/by-2-0.
// Output: Float32 header [x0, z0, step, w, h], then Int16 centimetres relative to the floor of the Porta Nigra.
import fs from 'node:fs';
import { inside } from '../src/util.js';
const [dir, mapFile, outFile] = process.argv.slice(2),
  map = JSON.parse(fs.readFileSync(mapFile)),
  LA = 49.759657,
  LO = 6.644012,
  N = 2 ** 16,
  tiles = new Map();
let W = 512;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.ppm'))) {
  const d = fs.readFileSync(`${dir}/${f}`),
    m = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(d.subarray(0, 40).toString('latin1')),
    [, x, y] = f.match(/_(\d+)_(\d+)/);
  W = +m[1];
  tiles.set(`${x}/${y}`, d.subarray(m[0].length));
}
const px = (i, j) => {
  const t = tiles.get(`${Math.floor(i / W)}/${Math.floor(j / W)}`);
  if (!t) throw new Error('missing tile');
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
const [x0, z0, x1, z1] = map.extent,
  S = 2,
  w = (x1 - x0) / S + 1,
  h = (z1 - z0) / S + 1,
  BASE = 134.75;
let g = new Float32Array(w * h);
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = raw(x0 + i * S, z0 + j * S) - BASE;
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
const soft = blur(g, 2.6),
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
for (const [p, f] of [[map.station, 5], ...map.buildings.filter((b) => b.own).map((b) => [b.p, 6])]) {
  const v = p.map((q) => at(...q)).sort((a, b) => a - b);
  pads.push([p, v[Math.floor(v.length * 0.25)], f]);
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
const out = Buffer.alloc(20 + w * h * 2);
[x0, z0, S, w, h].forEach((v, i) => out.writeFloatLE(v, i * 4));
g.forEach((v, i) => out.writeInt16LE(Math.round(v * 100), 20 + i * 2));
fs.writeFileSync(outFile, out);
let lo = 1e9,
  hi = -1e9;
for (const v of g) {
  lo = Math.min(lo, v);
  hi = Math.max(hi, v);
}
console.log(`${w} x ${h}, ${lo.toFixed(1)} to ${hi.toFixed(1)} m,`, out.length, 'bytes');
