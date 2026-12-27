// Convert an Overpass JSON export into the compact map used by the game.
//   node tools/build-map.mjs osm.json public/data/map.json
// Units: metres. Origin: Porta Nigra. +x east, +z south. Data (c) OpenStreetMap contributors, ODbL.
import fs from 'node:fs';
import C from 'clipper-lib';

const LAT0 = 49.759657, LON0 = 6.644012;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 111200;
const BOUNDS = [-460, -420, 460, 400];
const S = 100;
const r2 = v => Math.round(v * 100) / 100;
const pt = p => [r2((p.lon - LON0) * KX), r2(-(p.lat - LAT0) * KZ)];
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : undefined; };
const inB = ([x, z], m = 0) => x > BOUNDS[0] - m && x < BOUNDS[2] + m && z > BOUNDS[1] - m && z < BOUNDS[3] + m;

const els = JSON.parse(fs.readFileSync(process.argv[2])).elements;
const DRIVE = { secondary: 1, secondary_link: 1, residential: 1, unclassified: 1, living_street: 1, construction: 1, service: 1 };
const PED = new Set(['pedestrian', 'footway', 'path', 'cycleway', 'steps']);

// ---- clipper helpers
const toC = p => p.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) }));
const offset = (paths, d, open) => {
  const o = new C.ClipperOffset(2, 0.04 * S), out = [];
  o.AddPaths(paths, C.JoinType.jtRound, open ? C.EndType.etOpenRound : C.EndType.etClosedPolygon);
  o.Execute(out, d * S); return out;
};
const bool = (type, a, b) => {
  const c = new C.Clipper(), out = new C.PolyTree(), nz = C.PolyFillType.pftNonZero;
  c.AddPaths(a, C.PolyType.ptSubject, true);
  if (b?.length) c.AddPaths(b, C.PolyType.ptClip, true);
  c.Execute(type, out, nz, nz); return out;
};
const paths = t => C.Clipper.PolyTreeToPaths(t);
const { ctUnion, ctDifference, ctIntersection } = C.ClipType;
const union = a => paths(bool(ctUnion, a));
const diff = (a, b) => paths(bool(ctDifference, a, b));
const clean = ps => C.Clipper.CleanPolygons(ps, 0.03 * S).filter(p => p.length > 2);
const emit = ps => C.JS.PolyTreeToExPolygons(bool(ctUnion, clean(ps)))
  .filter(e => Math.abs(C.Clipper.Area(e.outer)) > 0.3 * S * S)
  .map(e => [e.outer, ...e.holes].map(r => r.flatMap(q => [q.X / S, q.Y / S])));
const ccw = p => (C.Clipper.Orientation(p) ? p : [...p].reverse());

const joinRings = ways => {
  const rings = []; ways = ways.map(w => [...w]);
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (ways.length) {
    let r = ways.shift(), again = true;
    while (again && !eq(r[0], r.at(-1))) {
      again = false;
      for (let i = 0; i < ways.length; i++) {
        let w = ways[i];
        if (eq(w.at(-1), r.at(-1))) w = [...w].reverse();
        if (eq(w[0], r.at(-1))) { r = r.concat(w.slice(1)); ways.splice(i, 1); again = true; break; }
      }
    }
    if (eq(r[0], r.at(-1))) r.pop();
    if (r.length > 2) rings.push(r);
  }
  return rings;
};

const out = { bounds: BOUNDS, buildings: [], roads: [], trees: [], signals: [], crossings: [], ground: {} };
const nodes = [], ped = [], grass = [], carriage = [], foot = [];

for (const e of els) {
  const t = e.tags ?? {};
  if (e.type === 'node') { nodes.push(e); continue; }
  if (t.building) {
    if (e.id === 1739171) continue; // Porta Nigra itself is hand-modelled
    let outers, holes = [];
    if (e.type === 'way') outers = [e.geometry.map(pt).slice(0, -1)];
    else {
      const m = e.members.filter(x => x.geometry);
      outers = joinRings(m.filter(x => x.role !== 'inner').map(x => x.geometry.map(pt)));
      holes = joinRings(m.filter(x => x.role === 'inner').map(x => x.geometry.map(pt)));
    }
    outers.forEach((p, i) => {
      if (p.length < 3 || !p.every(q => inB(q, 15))) return;
      const mx = p.reduce((a, q) => a + q[0], 0) / p.length, mz = p.reduce((a, q) => a + q[1], 0) / p.length;
      const u = mx * 0.8377 + mz * 0.5461, v = -mx * 0.5461 + mz * 0.8377; if (u > -19 && u < 23 && v > -11 && v < 10) { console.log('inside gate, skipped', e.id, t); return; }
      const b = { p, k: t.building };
      const put = (k, v) => { if (v !== undefined && v !== 0) b[k] = v; };
      if (!i && holes.length) b.h = holes;
      put('ht', num(t.height)); put('lv', num(t['building:levels'])); put('rl', num(t['roof:levels']));
      put('mn', num(t['building:min_level'])); put('rs', t['roof:shape']); put('c', t['building:colour']);
      put('rc', t['roof:colour']); put('n', t.name);
      if (t['roof:orientation'] === 'across') b.ac = 1;
      if (t.shop || t.amenity || t.tourism === 'hotel' || ['retail', 'commercial'].includes(t.building)) b.s = 1;
      out.buildings.push(b);
    });
  } else if (t.highway && e.type === 'way') {
    const p = e.geometry.map(pt);
    if (!p.some(q => inB(q, 30))) continue;
    if (DRIVE[t.highway]) {
      if (t.tunnel === 'yes' || num(t.layer) < 0 || t.area === 'yes' || t.indoor) continue;
      const lanes = num(t.lanes), one = t.oneway === 'yes';
      const main = t.highway.startsWith('secondary');
      const w = num(t.width) ?? (main ? (lanes ?? 2) * 3.3 + 0.6 : t.highway === 'service' ? 3.6 : t.highway === 'living_street' ? 4.8
        : lanes >= 2 ? lanes * 3.2 : one ? 5.2 : 6.6);
      const r = { p, k: t.highway, w: r2(Math.max(3, w)), nd: e.nodes };
      if (one) r.o = 1;
      if (lanes) r.l = lanes;
      if (t.name) r.n = t.name;
      if (/designated/.test(t['psv:lanes'] ?? '')) r.bus = t['psv:lanes'].split('|').map(x => +(x === 'designated'));
      if (/sett|cobble/.test(t.surface ?? '')) r.sett = 1;
      if (/gravel|ground/.test(t.surface ?? '') || t.access === 'no') r.minor = 1;
      out.roads.push(r); carriage.push(offset([toC(p)], w / 2, true));
    } else if (PED.has(t.highway)) {
      if (t.tunnel || num(t.layer) < 0) continue;
      const closed = t.area === 'yes' || (t.highway === 'pedestrian' && e.nodes[0] === e.nodes.at(-1) && p.length > 5);
      if (closed) ped.push(ccw(toC(p)));
      else (t.highway === 'pedestrian' ? ped : foot).push(...offset([toC(p)], t.highway === 'pedestrian' ? 3 : 1.2, true));
      if (t.name && t.highway === 'pedestrian') out.roads.push({ p, k: 'ped', n: t.name });
    }
  } else if (e.type === 'way') (t.place === 'square' ? ped : grass).push(ccw(toC(e.geometry.map(pt))));
}

// ---- partition the ground so that no two surfaces overlap
const rect = [[[BOUNDS[0], BOUNDS[1]], [BOUNDS[2], BOUNDS[1]], [BOUNDS[2], BOUNDS[3]], [BOUNDS[0], BOUNDS[3]]]].map(toC);
let road = union(carriage.flat());
road = offset(offset(road, 2.2), -2.2);           // closing => rounded kerb corners
road = clean(paths(bool(ctIntersection, road, rect)));
const pedU = diff(paths(bool(ctIntersection, union(ped), rect)), road);
const footU = diff(diff(paths(bool(ctIntersection, union(foot), rect)), road), pedU);
const grassU = diff(diff(diff(paths(bool(ctIntersection, union(grass), rect)), road), pedU), footU);
const taken = union([...road, ...pedU, ...footU, ...grassU]);
const walk = diff(paths(bool(ctIntersection, offset(road, 2.8), rect)), taken);
const rest = diff(rect, union([...taken, ...walk]));
out.ground = { road: emit(road), ped: emit(pedU), walk: emit([...footU, ...walk]), grass: emit(grassU), rest: emit(rest) };

// ---- junction degree and signal directions
const deg = new Map(), at = new Map();
for (const r of out.roads) if (r.nd) r.nd.forEach((n, i) => {
  if (r.k !== 'service') deg.set(n, (deg.get(n) ?? 0) + (i > 0) + (i < r.nd.length - 1));
  (at.get(n) ?? at.set(n, []).get(n)).push([r, i]);
});
for (const r of out.roads) if (r.nd) r.j = r.nd.map(n => +((deg.get(n) ?? 0) > 2));
for (const n of nodes) {
  const p = pt(n), t = n.tags; if (!inB(p, -3)) continue;
  if (t.natural === 'tree') { out.trees.push(p); continue; }
  const hit = at.get(n.id)?.find(([r]) => r.k !== 'service'); if (!hit) continue;
  const [r, i] = hit, a = r.p[Math.max(0, i - 1)], b = r.p[Math.min(r.p.length - 1, i + 1)];
  let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
  if (t.highway === 'traffic_signals') {
    if (t['traffic_signals:direction'] === 'backward' && !r.o) { dx = -dx; dz = -dz; }
    out.signals.push({ p, d: [r2(dx), r2(dz)], w: r.w, id: n.id, o: r.o ?? 0 });
  }
  if (t.highway === 'crossing' || t.crossing) out.crossings.push({ p, d: [r2(dx), r2(dz)], w: r.w, z: +(t.crossing_ref === 'zebra' || t.crossing === 'zebra' || t['crossing:markings'] === 'zebra') });
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v.length : Object.fromEntries(Object.entries(v).map(([a, b]) => [a, [b.length, b.flat(2).length / 2]]))])));
