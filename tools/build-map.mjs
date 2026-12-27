// Convert an Overpass JSON export into the compact map used by the game.
//   node tools/build-map.mjs osm.json public/data/map.json
// Units: metres. Origin: Porta Nigra. +x east, +z south. Data (c) OpenStreetMap contributors, ODbL.
import fs from 'node:fs';
import C from 'clipper-lib';

const LAT0 = 49.759657,
  LON0 = 6.644012;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180),
  KZ = 111200;
const PLAY = [-275, -125, 665, 460]; // drivable area: Hauptmarkt, Porta Nigra, Hauptbahnhof
const BOUNDS = [-350, -200, 740, 530]; // modelled area: a strip of scenery beyond the barriers
const STATION = 26543353;
const OWN = new Set([50284360, 50284368, 106551592]); // Dom, Liebfrauenkirche, St. Gangolf: outlines kept, modelled by hand
const FOOD = new Set(['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream']),
  SHOPS = new Set([...FOOD, 'bank', 'pharmacy', 'cinema']);
const S = 100;
const r2 = (v) => Math.round(v * 100) / 100;
const pt = (p) => [r2((p.lon - LON0) * KX), r2(-(p.lat - LAT0) * KZ)];
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};
const inB = ([x, z], m = 0) => x > BOUNDS[0] - m && x < BOUNDS[2] + m && z > BOUNDS[1] - m && z < BOUNDS[3] + m;

const els = JSON.parse(fs.readFileSync(process.argv[2])).elements;
const DRIVE = {
  secondary: 1,
  secondary_link: 1,
  residential: 1,
  unclassified: 1,
  living_street: 1,
  construction: 1,
  service: 1,
};
const PED = new Set(['pedestrian', 'footway', 'path', 'cycleway', 'steps']);

// ---- clipper helpers
const toC = (p) => p.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) }));
const offset = (paths, d, open) => {
  const o = new C.ClipperOffset(2, 0.04 * S),
    out = [];
  o.AddPaths(paths, C.JoinType.jtRound, open ? C.EndType.etOpenRound : C.EndType.etClosedPolygon);
  o.Execute(out, d * S);
  return out;
};
const bool = (type, a, b) => {
  const c = new C.Clipper(),
    out = new C.PolyTree(),
    nz = C.PolyFillType.pftNonZero;
  c.AddPaths(a, C.PolyType.ptSubject, true);
  if (b?.length) c.AddPaths(b, C.PolyType.ptClip, true);
  c.Execute(type, out, nz, nz);
  return out;
};
const paths = (t) => C.Clipper.PolyTreeToPaths(t);
const { ctUnion, ctDifference, ctIntersection } = C.ClipType;
const union = (a) => paths(bool(ctUnion, a));
const diff = (a, b) => paths(bool(ctDifference, a, b));
const clean = (ps) => C.Clipper.CleanPolygons(ps, 0.03 * S).filter((p) => p.length > 2);
const emit = (ps) =>
  C.JS.PolyTreeToExPolygons(bool(ctUnion, clean(ps)))
    .filter((e) => Math.abs(C.Clipper.Area(e.outer)) > 0.3 * S * S)
    .map((e) => [e.outer, ...e.holes].map((r) => r.flatMap((q) => [q.X / S, q.Y / S])));
const ccw = (p) => (C.Clipper.Orientation(p) ? p : [...p].reverse());

const joinRings = (ways) => {
  const rings = [];
  ways = ways.map((w) => [...w]);
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (ways.length) {
    let r = ways.shift(),
      again = true;
    while (again && !eq(r[0], r.at(-1))) {
      again = false;
      for (let i = 0; i < ways.length; i++) {
        let w = ways[i];
        if (eq(w.at(-1), r.at(-1))) w = [...w].reverse();
        if (eq(w[0], r.at(-1))) {
          r = r.concat(w.slice(1));
          ways.splice(i, 1);
          again = true;
          break;
        }
      }
    }
    if (eq(r[0], r.at(-1))) r.pop();
    if (r.length > 2) rings.push(r);
  }
  return rings;
};

const out = {
  bounds: PLAY,
  extent: BOUNDS,
  rails: [],
  platforms: [],
  pois: [],
  furniture: [],
  barriers: [],
  buildings: [],
  roads: [],
  trees: [],
  signals: [],
  crossings: [],
  ground: {},
};
// The Hauptmarkt is only a relation in OSM; this outline runs under the surrounding house fronts.
const MARKET = [
  [-203, 286],
  [-228, 314],
  [-247, 311],
  [-253, 338],
  [-230, 351],
  [-196, 377],
  [-186, 372],
  [-181, 356],
  [-175, 343],
  [-172, 328],
  [-162, 312],
  [-163, 290],
  [-168, 275],
  [-184, 276],
];
const nodes = [],
  ballast = [],
  railWays = [],
  ped = [],
  grass = [],
  carriage = [],
  foot = [];

for (const e of els) {
  const t = e.tags ?? {};
  if (e.type === 'node') {
    nodes.push(e);
    continue;
  }
  if (t.railway === 'rail' && e.type === 'way') {
    const p = e.geometry.map(pt);
    if (!p.some((q) => inB(q, 30)) || t.tunnel) continue;
    railWays.push({ p, nd: e.nodes });
    out.rails.push(p);
    ballast.push(...offset([toC(p)], 2.1, true));
    continue;
  }
  if (t.railway === 'platform' && t.ref) {
    const rs =
      e.type === 'way'
        ? [e.geometry.map(pt)]
        : joinRings(e.members.filter((x) => x.geometry && x.role !== 'inner').map((x) => x.geometry.map(pt)));
    for (const p of rs) out.platforms.push({ p, ref: t.ref });
    continue;
  }
  if (t.barrier && e.type === 'way' && !t.building && !t.highway) {
    const k = { hedge: 'hedge', fence: 'fence', wall: 'wall' }[t.barrier],
      p = e.geometry.map(pt);
    if (k && p.every((q) => inB(q))) out.barriers.push({ k, p, h: num(t.height) });
    continue;
  }
  if (t.building) {
    if (e.id === STATION) {
      out.station = e.geometry.map(pt).slice(0, -1);
      continue;
    } // hand-modelled too
    if (e.id === 1739171) continue; // Porta Nigra itself is hand-modelled
    let outers,
      holes = [];
    if (e.type === 'way') outers = [e.geometry.map(pt).slice(0, -1)];
    else {
      const m = e.members.filter((x) => x.geometry);
      outers = joinRings(m.filter((x) => x.role !== 'inner').map((x) => x.geometry.map(pt)));
      holes = joinRings(m.filter((x) => x.role === 'inner').map((x) => x.geometry.map(pt)));
    }
    outers.forEach((p, i) => {
      if (p.length < 3 || !p.every((q) => inB(q, 15))) return;
      const mx = p.reduce((a, q) => a + q[0], 0) / p.length,
        mz = p.reduce((a, q) => a + q[1], 0) / p.length;
      const u = mx * 0.8377 + mz * 0.5461,
        v = -mx * 0.5461 + mz * 0.8377;
      if (u > -19 && u < 23 && v > -11 && v < 10) {
        console.log('inside gate, skipped', e.id, t);
        return;
      }
      const b = { p, k: t.building };
      if (OWN.has(e.id)) b.own = 1;
      if (!i && t.name && t.name.length < 32 && (t.shop || SHOPS.has(t.amenity) || t.tourism === 'hotel'))
        out.pois.push({ p: [r2(mx), r2(mz)], n: t.name, b: 1, ...(FOOD.has(t.amenity) && { f: 1 }) });
      const put = (k, v) => {
        if (v !== undefined && v !== 0) b[k] = v;
      };
      if (!i && holes.length) b.h = holes;
      put('ht', num(t.height));
      put('lv', num(t['building:levels']));
      put('rl', num(t['roof:levels']));
      put('mn', num(t['building:min_level']));
      put('rs', t['roof:shape']);
      put('c', t['building:colour']);
      put('rc', t['roof:colour']);
      put('n', t.name);
      if (t['roof:orientation'] === 'across') b.ac = 1;
      if (t.shop || t.amenity || t.tourism === 'hotel' || ['retail', 'commercial'].includes(t.building)) b.s = 1;
      let ar = 0;
      const q = b.p.flat();
      for (let i = 0, n = q.length; i < n; i += 2) ar += q[i] * q[(i + 3) % n] - q[(i + 2) % n] * q[i + 1];
      if (Math.abs(ar) / 2 < 14 && !b.own) return; // kiosks and transformer boxes
      out.buildings.push(b);
    });
  } else if (t.highway && e.type === 'way') {
    const p = e.geometry.map(pt);
    if (!p.some((q) => inB(q, 30))) continue;
    if (DRIVE[t.highway]) {
      if (t.tunnel === 'yes' || num(t.layer) < 0 || t.area === 'yes' || t.indoor) continue;
      const lanes = num(t.lanes),
        one = t.oneway === 'yes';
      const main = t.highway.startsWith('secondary');
      const w =
        num(t.width) ??
        (main
          ? (lanes ?? 2) * 3.3 + 0.6
          : t.highway === 'service'
            ? 3.6
            : t.highway === 'living_street'
              ? 4.8
              : lanes >= 2
                ? lanes * 3.2
                : one
                  ? 5.2
                  : 6.6);
      const r = { p, k: t.highway, w: r2(Math.max(3, w)), nd: e.nodes };
      if (one) r.o = 1;
      if (lanes) r.l = lanes;
      if (t.name) r.n = t.name;
      if (t['turn:lanes'] && one) r.tl = t['turn:lanes'];
      if (/designated/.test(t['psv:lanes'] ?? '')) r.bus = t['psv:lanes'].split('|').map((x) => +(x === 'designated'));
      if (/sett|cobble/.test(t.surface ?? '')) r.sett = 1;
      if (/gravel|ground/.test(t.surface ?? '') || t.access === 'no') r.minor = 1;
      out.roads.push(r);
      carriage.push(offset([toC(p)], w / 2, true));
    } else if (PED.has(t.highway)) {
      if (t.tunnel || num(t.layer) < 0) continue;
      const closed = t.area === 'yes' || (t.highway === 'pedestrian' && e.nodes[0] === e.nodes.at(-1) && p.length > 5);
      if (closed) ped.push(ccw(toC(p)));
      else
        (t.highway === 'pedestrian' ? ped : foot).push(...offset([toC(p)], t.highway === 'pedestrian' ? 3 : 1.2, true));
      if (t.name && t.highway === 'pedestrian') out.roads.push({ p, k: 'ped', n: t.name });
    }
  } else if (e.type === 'way') (t.place === 'square' ? ped : grass).push(ccw(toC(e.geometry.map(pt))));
}

ped.push(ccw(toC(MARKET)));
// ---- partition the ground so that no two surfaces overlap
const rect = [
  [
    [BOUNDS[0], BOUNDS[1]],
    [BOUNDS[2], BOUNDS[1]],
    [BOUNDS[2], BOUNDS[3]],
    [BOUNDS[0], BOUNDS[3]],
  ],
].map(toC);
let road = union(carriage.flat());
road = offset(offset(road, 2.2), -2.2); // closing => rounded kerb corners
road = clean(paths(bool(ctIntersection, road, rect)));
const pedU = diff(paths(bool(ctIntersection, union(ped), rect)), road);
const ballU = diff(diff(paths(bool(ctIntersection, union(ballast), rect)), road), pedU);
const footU = diff(diff(diff(paths(bool(ctIntersection, union(foot), rect)), road), pedU), ballU);
const grassU = diff(diff(diff(diff(paths(bool(ctIntersection, union(grass), rect)), road), pedU), footU), ballU);
const taken = union([...road, ...ballU, ...pedU, ...footU, ...grassU]);
const walk = diff(paths(bool(ctIntersection, offset(road, 2.8), rect)), taken);
const rest = diff(rect, union([...taken, ...walk]));
out.ground = {
  road: emit(road),
  ped: emit(pedU),
  walk: emit([...footU, ...walk]),
  grass: emit(grassU),
  rest: emit(rest),
  ballast: emit(ballU),
};

// ---- fence line around the railway, and one through track for the train
const plat = out.platforms.map((q) => ccw(toC(q.p)));
out.railFence = clean(paths(bool(ctIntersection, union([...offset(ballU, 1.6), ...offset(plat, 0.4)]), rect))).map(
  (r2_) => r2_.flatMap((q) => [q.X / S, q.Y / S]),
);
{
  const adj = new Map();
  for (const w of railWays)
    w.p.forEach((p, i) => {
      for (const j of [i - 1, i + 1])
        if (w.p[j]) (adj.get(w.nd[i]) ?? adj.set(w.nd[i], []).get(w.nd[i])).push([w.nd[j], w.p[j], p]);
    });
  // start on the straight rail edge closest to the south side of platform 10;11
  let best = [1e9];
  for (const w of railWays)
    w.p.forEach((p, i) => {
      if (!w.p[i + 1]) return;
      const q = w.p[i + 1],
        L = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let t = 0; t <= 1; t += 0.1) {
        const d = Math.hypot(p[0] + (q[0] - p[0]) * t - 603, p[1] + (q[1] - p[1]) * t - 296.5);
        if (d < best[0]) best = [d, w.nd[i], p, w.nd[i + 1], q];
      }
    });
  const walk1 = (a, pa, b, pb) => {
    const o = [pb];
    for (let k = 0; k < 400; k++) {
      const L = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]),
        n = (adj.get(b) ?? [])
          .filter(([id]) => id !== a)
          .map(([id, p]) => [
            ((p[0] - pb[0]) * (pb[0] - pa[0]) + (p[1] - pb[1]) * (pb[1] - pa[1])) /
              L /
              Math.hypot(p[0] - pb[0], p[1] - pb[1]),
            id,
            p,
          ])
          .sort((x, y) => y[0] - x[0])[0];
      if (!n || n[0] < 0.9) break;
      a = b;
      pa = pb;
      b = n[1];
      pb = n[2];
      o.push(pb);
    }
    return o;
  };
  const [d, a, pa, b, pb] = best;
  out.track = [...walk1(b, pb, a, pa).reverse(), ...walk1(a, pa, b, pb)];
  console.log('train track', d.toFixed(1), out.track[0], out.track.at(-1));
}

// ---- junction degree and signal directions
const deg = new Map(),
  at = new Map();
for (const r of out.roads)
  if (r.nd)
    r.nd.forEach((n, i) => {
      if (r.k !== 'service') deg.set(n, (deg.get(n) ?? 0) + (i > 0) + (i < r.nd.length - 1));
      (at.get(n) ?? at.set(n, []).get(n)).push([r, i]);
    });
for (const r of out.roads) if (r.nd) r.j = r.nd.map((n) => +((deg.get(n) ?? 0) > 2));
for (const n of nodes) {
  const p = pt(n),
    t = n.tags;
  if (!inB(p, -3)) continue;
  if (t.name && t.name.length < 32 && (t.shop || SHOPS.has(t.amenity) || t.tourism === 'hotel')) {
    out.pois.push({ p, n: t.name, ...(FOOD.has(t.amenity) && { f: 1 }) });
    continue;
  }
  const fk =
    {
      bench: 'bench',
      waste_basket: 'bin',
      post_box: 'post',
      bicycle_parking: 'bike',
      taxi: 'taxi',
      shelter: 'shelter',
    }[t.amenity] ??
    { bollard: 'bollard', block: 'block' }[t.barrier] ??
    (t.highway === 'bus_stop' ? 'stop' : 0);
  if (fk) {
    out.furniture.push({ p, k: fk, a: num(t.direction), n: fk === 'stop' ? t.name : undefined });
    continue;
  }
  if (t.natural === 'tree') {
    out.trees.push(p);
    continue;
  }
  const hit = at.get(n.id)?.find(([r]) => r.k !== 'service');
  if (!hit) continue;
  const [r, i] = hit,
    a = r.p[Math.max(0, i - 1)],
    b = r.p[Math.min(r.p.length - 1, i + 1)];
  let dx = b[0] - a[0],
    dz = b[1] - a[1];
  const L = Math.hypot(dx, dz);
  dx /= L;
  dz /= L;
  if (t.highway === 'traffic_signals') {
    if (t['traffic_signals:direction'] === 'backward' && !r.o) {
      dx = -dx;
      dz = -dz;
    }
    out.signals.push({ p, d: [r2(dx), r2(dz)], w: r.w, id: n.id, o: r.o ?? 0 });
  }
  if (t.highway === 'crossing' || t.crossing)
    out.crossings.push({
      p,
      d: [r2(dx), r2(dz)],
      w: r.w,
      z: +(t.crossing_ref === 'zebra' || t.crossing === 'zebra' || t['crossing:markings'] === 'zebra'),
    });
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log(
  Object.fromEntries(
    Object.entries(out).map(([k, v]) => [
      k,
      Array.isArray(v)
        ? v.length
        : Object.fromEntries(Object.entries(v).map(([a, b]) => [a, [b.length, b.flat(2).length / 2]])),
    ]),
  ),
);
