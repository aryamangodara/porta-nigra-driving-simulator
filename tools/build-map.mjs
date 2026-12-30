// Convert an Overpass JSON export into the compact map used by the game.
//   node tools/build-map.mjs osm.json osm-uni.json public/data/map.json
// Units: metres. Origin: Porta Nigra. +x east, +z south. Data (c) OpenStreetMap contributors, ODbL.
import fs from 'node:fs';
import C from 'clipper-lib';
import { DECKS, UNDER, balconyEdge, deckBox, deckFrame } from '../src/places.js';
import { Area } from '../src/area.js';
import { inside } from '../src/util.js';
import { CAMPUS, PARK, WAY_UP, condense } from './condense.mjs';

const LAT0 = 49.759657,
  LON0 = 6.644012;
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180),
  KZ = 111200;
// drivable area: Porta Nigra, Hauptbahnhof and Hauptmarkt, then the Kornmarkt, the Römerbrücke and the Westbahnhof
const CITY = [
  [-275, -125],
  [665, -125],
  [665, 460],
  [-275, 460],
  [-283, 540],
  [-335, 588],
  [-425, 594],
  [-486, 640],
  [-520, 700],
  [-640, 800],
  [-740, 862],
  [-1000, 912],
  [-1060, 950],
  [-1330, 975],
  [-1545, 985],
  [-1545, 738],
  [-1440, 700],
  [-1330, 690],
  [-1200, 588],
  [-1095, 588],
  [-1062, 745],
  [-1000, 768],
  [-880, 742],
  [-790, 700],
  [-705, 640],
  [-625, 560],
  [-545, 510],
  [-480, 455],
  [-405, 375],
  [-275, 292],
];
// modelled area: a strip of scenery beyond the barriers, and the banks of the Mosel as far as one sees them from the bridge
const OLD = [-350, -200, 740, 530],
  BANKS = [
    [-1470, 330],
    [-1030, 330],
    [-1030, 1105],
    [-1500, 1105],
  ],
  BOUNDS = [-1622, -520, 2140, 1500];
const RIVER = [-2700, -1500, -300, 2900]; // the water itself, up to the next bends
const STATION = 26543353;
// Dom, Liebfrauenkirche, St. Gangolf, the old Westbahnhof and both river cranes: outlines kept, modelled by hand
const OWN = new Set([50284360, 50284368, 106551592, 48459313, 128045670, 128045671]);
// the campus of the university: modelled by hand in campus.js, on the slope as it is
const UNI = new Set([
  ...[88343458, 88343460, 88403431, 88403440, 77112877], // A to E
  ...[77113647, 51916370, 88407223, 51916425, 101741553], // library, Audimax and Mensa, N, geological laboratory, P
  ...[105705597, 107321281, 107321285, 157865639, 44842747, 88818638, 130697325, 130697330, 1564206689], // V, Studihaus, DM
]);
// lifts, stairs, shelters and footbridge of the new station Trier West: modelled by hand
const PLATFORM_PARTS = (id) => id >= 1484049090 && id <= 1484049104;
const FOOD = new Set(['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream']),
  SHOPS = new Set([
    ...FOOD,
    ...['bank', 'pharmacy', 'cinema', 'nightclub', 'post_office', 'casino', 'biergarten', 'hookah_lounge'],
    ...['driving_school', 'theatre', 'library'],
  ]);
/** The game is for all ages: no signs of adult shops and the like. */
const ADULT = (t) =>
  t.shop === 'erotic' ||
  ['stripclub', 'brothel', 'swingerclub'].includes(t.amenity) ||
  /pleasure shop|gaykino|erotik|sex.?(shop|kino)/i.test(t.name ?? '');
const S = 100;
/** On the way to the university, outside the city. */
const UPHILL = ([x, z]) => x > 880 || z < -330;
const r2 = (v) => Math.round(v * 100) / 100;
const pt = (p) => [r2((p.lon - LON0) * KX), r2(-(p.lat - LAT0) * KZ)];
const num = (v) => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
};

const els = JSON.parse(fs.readFileSync(process.argv[2])).elements;
// the way up to the university comes after the city, so that nothing in the city changes its place in the lists
{
  const known = new Set(els.map((e) => e.type + e.id)),
    back = ([x, z]) => ({ lon: LON0 + x / KX, lat: LAT0 - z / KZ }),
    metres = (p) => [(p.lon - LON0) * KX, -(p.lat - LAT0) * KZ];
  els.push(
    ...condense(JSON.parse(fs.readFileSync(process.argv[3])).elements, metres, back).filter(
      (e) => !known.has(e.type + e.id),
    ),
  );
}
const DRIVE = {
  primary: 1,
  primary_link: 1,
  tertiary: 1,
  tertiary_link: 1,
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
const platforms = () => [...out.platforms, ...out.west.platforms].map((q) => ccw(toC(q.p)));
const ccw = (p) => (C.Clipper.Orientation(p) ? p : [...p].reverse());

/** The width of the carriageway of a street. */
const widthOf = (t, main) => {
  const lanes = num(t.lanes);
  return (
    (t.name === 'Römerbrücke' && lanes > 1 ? DECKS.roman.road : num(t.width)) ??
    (main
      ? Math.min(lanes ?? 2, WAY_UP.has(t.name) ? 3 : 9) * 3.3 + 0.6
      : t.name === 'Universitätsring'
        ? 6.4
        : t.highway === 'service'
          ? 3.6
          : t.highway === 'living_street'
            ? 4.8
            : lanes >= 2
              ? lanes * 3.2
              : t.oneway === 'yes'
                ? 5.2
                : 6.6)
  );
};
// the drivable area: the city, one road up to the university, and the campus
const PLAY = (() => {
  const strips = [];
  for (const e of els) {
    const t = e.tags ?? {};
    if (e.type !== 'way' || !WAY_UP.has(t.name) || !/^secondary/.test(t.highway) || !e.geometry) continue;
    const p = e.geometry.map(pt);
    // only what lies on the way: the same streets go on elsewhere
    if (
      p.some(
        ([x, z]) =>
          x < 620 || (x < 760 && z < -330) || (x > 880 && x < 1000 && z < -470) || (x < 870 && z < -480) || z > 1235,
      )
    )
      continue;
    strips.push(...offset([toC(p)], widthOf(t, true) / 2 + 12.6, true));
  }
  const all = offset(offset([...union([...strips, ccw(toC(CITY)), ccw(toC(CAMPUS))])], 9), -9),
    [ring] = C.Clipper.CleanPolygons(all, 1.2 * S).sort(
      (a, b) => Math.abs(C.Clipper.Area(b)) - Math.abs(C.Clipper.Area(a)),
    );
  return ring.map((q) => [q.X / S, q.Y / S]);
})();
const box = ([x0, z0, x1, z1]) => [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ],
  play = new Area(PLAY),
  // the outline of everything that is modelled
  MODEL = clean(union([...offset([ccw(toC(PLAY))], 75), ccw(toC(box(OLD))), ccw(toC(BANKS)), ccw(toC(PARK))])),
  model = new Area(
    MODEL.sort((a, b) => Math.abs(C.Clipper.Area(b)) - Math.abs(C.Clipper.Area(a)))[0].map((q) => [q.X / S, q.Y / S]),
  ),
  inB = ([x, z], m = 0) => model.has(x, z, -m);
// bridges: the ground beside and below them is drawn by the bridges themselves
const decks = Object.values(DECKS).map((d) => ({ top: deckBox(d), room: deckBox(d, UNDER) })),
  ROOM = decks.map((d) => ccw(toC(d.room))),
  under = (x, z) => decks.some((d) => inside(d.room, x, z));
/** The parts of a way that do not run below a bridge; new end points get ids of their own. */
let extra = -1;
const cutWay = (p, nd) => {
  const parts = [];
  let cur = null;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]],
      n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])) || 1;
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
        id = k === 0 ? nd[i - 1] : k === n ? nd[i] : 0,
        out = !under(...q);
      if (out && !cur) parts.push((cur = { p: [q.map(r2)], nd: [id || extra--] }));
      else if (out && id) {
        cur.p.push(q);
        cur.nd.push(id);
      } else if (out) cur.last = q;
      else if (cur) {
        if (cur.last) {
          cur.p.push(cur.last.map(r2));
          cur.nd.push(extra--);
        }
        cur = null;
      }
      if (cur && id) cur.last = null;
    }
  }
  return parts.filter((q) => q.p.length > 1);
};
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
  west: { rails: [], platforms: [] },
  pois: [],
  ponds: [],
  carparks: [],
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
// the Mosel, without the little holes that the piers leave in it
const river = (() => {
    const o = [],
      i = [];
    for (const e of els)
      if (e.type === 'relation' && e.tags?.water === 'river') {
        const m = e.members.filter((x) => x.geometry?.length > 1);
        o.push(...joinRings(m.filter((x) => x.role !== 'inner').map((x) => x.geometry.map(pt))));
        i.push(...joinRings(m.filter((x) => x.role === 'inner').map((x) => x.geometry.map(pt))));
      }
    const big = (p) => Math.abs(C.Clipper.Area(toC(p))) > 900 * S * S,
      water = diff(
        union(o.filter(big).map((p) => ccw(toC(p)))),
        i.filter(big).map((p) => ccw(toC(p))),
      );
    return paths(bool(ctIntersection, water, [toC(box(RIVER))]));
  })(),
  wetRings = river.map((p) => p.map((q) => [q.X / S, q.Y / S])),
  wet = (x, z) => wetRings.filter((p) => inside(p, x, z)).length % 2 === 1;
const nodes = [],
  gravel = [],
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
    const parts = cutWay(p, e.nodes);
    out.rails.push(...parts.map((q) => q.p));
    if (parts.length !== 1 || parts[0].p.length !== p.length) out.west.rails.push(p); // runs below the flyover
    ballast.push(...offset([toC(p)], 2.1, true));
    continue;
  }
  if (t.railway === 'platform' && t.ref) {
    const rs =
      e.type === 'way'
        ? [e.geometry.map(pt)]
        : joinRings(e.members.filter((x) => x.geometry && x.role !== 'inner').map((x) => x.geometry.map(pt)));
    for (const p of rs) (p[0][0] < -900 ? out.west : out).platforms.push({ p, ref: t.ref });
    continue;
  }
  if (t.barrier && e.type === 'way' && !t.building && !t.highway) {
    const k = { hedge: 'hedge', fence: 'fence', wall: 'wall', retaining_wall: 'wall' }[t.barrier],
      p = e.geometry.map(pt);
    if (k && p.every((q) => inB(q)))
      out.barriers.push({ k, p, h: t.barrier === 'retaining_wall' ? 0.95 : num(t.height) });
    continue;
  }
  if (t.building) {
    if (e.id === STATION) {
      out.station = e.geometry.map(pt).slice(0, -1);
      continue;
    } // hand-modelled too
    if (e.id === 1739171 || PLATFORM_PARTS(e.id)) continue; // the Porta Nigra itself is hand-modelled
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
      if (UNI.has(e.id)) Object.assign(b, { own: 2, id: e.id });
      if (!play.has(mx, mz, -62)) b.far = 1; // only seen from a distance
      if (!b.own && river.length && wet(mx, mz)) return;
      if (!i && t.name && t.name.length < 70 && !ADULT(t) && (t.shop || SHOPS.has(t.amenity) || t.tourism === 'hotel'))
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
    const parts = t.bridge ? [{ p, nd: e.nodes }] : cutWay(p, e.nodes);
    if (DRIVE[t.highway]) {
      if (t.tunnel === 'yes' || num(t.layer) < 0 || t.area === 'yes' || t.indoor) continue;
      const lanes = num(t.lanes),
        one = t.oneway === 'yes';
      const main = /^(primary|secondary|tertiary)/.test(t.highway) || t.name === 'Römerbrücke';
      const w = widthOf(t, main);
      for (const q of parts) {
        const r = {
          p: q.p,
          k: main ? 'secondary' : t.name === 'Universitätsring' ? 'residential' : t.highway,
          w: r2(Math.max(3, w)),
          nd: q.nd,
        };
        if (one) r.o = 1;
        if (lanes) r.l = lanes;
        if (t.name) r.n = t.name;
        if (t['cycleway:right'] === 'lane' && t.bridge) r.bike = DECKS.roman.bike;
        if (t['turn:lanes:forward']) r.tl = t['turn:lanes:forward'];
        if (t['turn:lanes'] && one) r.tl = t['turn:lanes'];
        if (/designated/.test(t['psv:lanes'] ?? ''))
          r.bus = t['psv:lanes'].split('|').map((x) => +(x === 'designated'));
        if (/sett|cobble/.test(t.surface ?? '')) r.sett = 1;
        if (/gravel|ground/.test(t.surface ?? '') || t.access === 'no') r.minor = 1;
        out.roads.push(r);
      }
      const strip = offset([toC(p)], w / 2, true);
      carriage.push(t.bridge ? strip : diff(strip, ROOM));
    } else if (PED.has(t.highway)) {
      if (t.tunnel || num(t.layer) < 0) continue;
      const closed = t.area === 'yes' || (t.highway === 'pedestrian' && e.nodes[0] === e.nodes.at(-1) && p.length > 5);
      if (closed) ped.push(ccw(toC(p)));
      else
        for (const q of parts)
          (t.highway === 'pedestrian' ? ped : foot).push(
            ...offset([toC(q.p)], t.highway === 'pedestrian' ? 3 : 1.2, true),
          );
      if (t.name && t.highway === 'pedestrian') out.roads.push({ p, k: 'ped', n: t.name });
    }
  } else if (t.place === 'square') {
    for (const p of e.type === 'way'
      ? [e.geometry.map(pt)]
      : joinRings(e.members.filter((x) => x.geometry && x.role !== 'inner').map((x) => x.geometry.map(pt))))
      if (p.some((q) => inB(q))) ped.push(ccw(toC(p)));
  } else if (e.type === 'way' && !t.waterway && !t.man_made && !t.public_transport && !t.railway) {
    const p = e.geometry.map(pt);
    if (!p.some((q) => inB(q))) continue;
    // up on the hill the car parks are tarmac one can drive on, and the ponds are water
    if (UPHILL(p[0]) && t.amenity === 'parking') {
      carriage.push([ccw(toC(p))]);
      if (inside(CAMPUS, ...p[0]) || inside(CAMPUS, ...p[2])) out.carparks.push(p.slice(0, -1));
    } else if (UPHILL(p[0]) && t.natural === 'water') out.ponds.push(p.slice(0, -1));
    else if (t.leisure === 'park' && inside(p, -395.6, 501.2))
      gravel.push(ccw(toC(p))); // under the trees of the Kornmarkt
    else if (t.landuse !== 'railway') grass.push(ccw(toC(p)));
  }
}

ped.push(ccw(toC(MARKET)));
// ---- partition the ground so that no two surfaces overlap
const rect = MODEL,
  within = (a) => paths(bool(ctIntersection, union(a), rect)),
  TOPS = union([
    ...decks.map((d) => ccw(toC(d.top))),
    ccw(toC([...balconyEdge(), [71.4, 0]].map((q) => deckFrame(DECKS.roman).to(...q)))),
  ]);
let road = union(carriage.flat());
road = offset(offset(road, 2.2), -2.2); // closing => rounded kerb corners
road = clean(within(road));
// beside and below a bridge nothing of this is drawn; on it there are only road and pavement
const aside = diff(ROOM, TOPS);
road = diff(road, aside);
const closed = union([...road, ...river, ...ROOM]);
const pedU = diff(within(ped), [...closed, ...gravel]); // the sandy square around the Georgsbrunnen stays sandy
const ballU = diff(diff(within(ballast), closed), pedU);
const footU = diff(diff(diff(within(foot), closed), pedU), ballU);
const gravelU = diff(diff(diff(within([...gravel, 0].filter(Boolean)), closed), pedU), footU);
const grassU = diff(diff(diff(diff(within(grass), closed), pedU), footU), ballU);
const onDeck = diff(TOPS, road);
// what is left over is worked out tile by tile: one big union of everything takes minutes
const TILE = 160,
  walk = [],
  meadow = [],
  rest = [];
{
  const span = (p) => {
      const b = C.Clipper.GetBounds([p]);
      return { p, b };
    },
    parts = [...closed, ...ballU, ...pedU, ...footU, ...grassU, ...gravelU].map(span),
    kerbside = offset(road, 2.8).map(span),
    bank = offset(river, 46).map(span),
    // the meadows reach a little into the water, so that no gap opens at its edge
    wetU = [...offset(river, -3), ...ROOM, ...offset(platforms(), 0.5)].map(span),
    dry = [...road, ...ballU, ...pedU, ...footU, ...grassU, ...gravelU].map(span);
  for (let x = BOUNDS[0]; x < BOUNDS[2]; x += TILE)
    for (let z = BOUNDS[1]; z < BOUNDS[3]; z += TILE) {
      const t = toC(box([x, z, x + TILE, z + TILE])),
        [x0, z0, x1, z1] = [x, z, x + TILE, z + TILE].map((v) => v * S),
        here = (l) => {
          const near = l.filter(({ b }) => b.right > x0 && b.left < x1 && b.bottom > z0 && b.top < z1).map((q) => q.p);
          return near.length ? paths(bool(ctIntersection, near, [t])) : [];
        },
        ground = here(MODEL.map(span));
      if (!ground.length) continue;
      const taken = here(parts),
        w = diff(here(kerbside), taken),
        on = paths(bool(ctIntersection, w, ground)),
        m = diff(paths(bool(ctIntersection, here(bank), ground)), [...here(dry), ...here(wetU), ...on]);
      walk.push(...on);
      meadow.push(emit(m));
      // gardens and lawns instead of the yards of the old town
      (UPHILL([x + TILE / 2, z + TILE / 2]) ? meadow : rest).push(emit(diff(ground, [...taken, ...on, ...m])));
    }
}
out.ground = {
  road: emit(road),
  ped: emit(pedU),
  walk: emit([...footU, ...walk]),
  deck: emit(onDeck), // walkways on the bridges
  grass: emit(grassU),
  meadow: meadow.flat(),
  rest: [...rest.flat(), ...emit(gravelU)],
  ballast: emit(ballU),
};
out.outline = MODEL.map((p) => p.map((q) => [q.X / S, q.Y / S]));
out.water = emit(paths(bool(ctIntersection, river, rect)));
out.river = emit(C.Clipper.CleanPolygons(river, 0.6 * S));
// the surface that is drawn runs on below the banks, which are not exact to the metre
out.sheet = emit(C.Clipper.CleanPolygons(offset(river, 4), 0.6 * S));

// ---- the country around the model: a coarse grid with the river and the model cut out of it
{
  const s = 32,
    x0 = -2880,
    z0 = -1664,
    w = 196,
    h = 146,
    stream = new Area(
      out.river
        .sort((p, q) => q[0].length - p[0].length)[0][0]
        .reduce((l, v, i) => (i % 2 ? l.at(-1).push(v) : l.push([v]), l), []),
    ),
    inner = offset(MODEL, -2),
    strip = offset(river, 18),
    part = [];
  let cells = '';
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + i * s,
        z = z0 + j * s,
        r = s * 0.75,
        dm = model.dist(x + s / 2, z + s / 2),
        dr = stream.dist(x + s / 2, z + s / 2);
      if (dm > r + 2 || dr > r) cells += '0';
      else if (dm < -r && dr < -r - 18) cells += '1';
      else {
        cells += '2';
        const land = diff([ccw(toC(box([x, z, x + s, z + s])))], [...river, ...inner]);
        for (const piece of [paths(bool(ctIntersection, land, strip)), diff(land, strip)]) part.push(...emit(piece));
      }
    }
  out.land = { x0, z0, s, w, cells: cells.replace(/(.)\1{3,}/g, (m, c) => `${c}x${m.length};`), part };
}

// ---- fence line around the railway, and one through track for the train
out.railFence = clean(
  paths(
    bool(ctIntersection, diff(union([...offset(ballU, 1.6), ...offset(platforms(), 0.4)]), offset(ROOM, 0.4)), rect),
  ),
).map((r2_) => r2_.flatMap((q) => [q.X / S, q.Y / S]));
{
  const adj = new Map();
  for (const w of railWays)
    w.p.forEach((p, i) => {
      for (const j of [i - 1, i + 1])
        if (w.p[j]) (adj.get(w.nd[i]) ?? adj.set(w.nd[i], []).get(w.nd[i])).push([w.nd[j], w.p[j], p]);
    });
  // the rail edge closest to a point: the south side of platform 10;11, and platform 2 of the Westbahnhof
  const nearest = (px, pz) => {
    let best = [1e9];
    for (const w of railWays)
      w.p.forEach((p, i) => {
        if (!w.p[i + 1]) return;
        const q = w.p[i + 1],
          L = Math.hypot(q[0] - p[0], q[1] - p[1]);
        for (let t = 0; t <= 1; t += 0.1) {
          const d = Math.hypot(p[0] + (q[0] - p[0]) * t - px, p[1] + (q[1] - p[1]) * t - pz);
          if (d < best[0]) best = [d, w.nd[i], p, w.nd[i + 1], q];
        }
      });
    return best;
  };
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
  for (const [o, x, z] of [
    [out, 603, 296.5],
    [out.west, -1465.5, 880],
  ]) {
    const [d, a, pa, b, pb] = nearest(x, z);
    o.track = [...walk1(b, pb, a, pa).reverse(), ...walk1(a, pa, b, pb)];
    console.log('train track', d.toFixed(1), o.track[0], o.track.at(-1));
  }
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
  if (!inB(p, -3) || under(...p)) continue;
  if (ADULT(t)) continue;
  if (t.name && t.name.length < 70 && (t.shop || SHOPS.has(t.amenity) || t.tourism === 'hotel')) {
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
// a house that spans a street: its ground floor is open, as in the Dominikanerstraße
for (const b of out.buildings) {
  if (b.k !== 'bridge' || b.mn) continue;
  const under = ([ax, az], [bx, bz]) =>
    Array.from({ length: 21 }, (_, i) => i / 20).some((t) => inside(b.p, ax + (bx - ax) * t, az + (bz - az) * t));
  if (out.roads.some((r) => r.nd && r.p.some((q, i) => i && under(r.p[i - 1], q)))) b.mn = 1;
}
fs.writeFileSync(process.argv[4], JSON.stringify(out));
console.log(
  Object.fromEntries(
    Object.entries(out).map(([k, v]) => [
      k,
      Array.isArray(v)
        ? v.length
        : Object.fromEntries(
            Object.entries(v).map(([a, b]) => [
              a,
              Array.isArray(b) ? [b.length, b.flat(2).length / 2] : (b.length ?? b),
            ]),
          ),
    ]),
  ),
);
