// The road up to the university, condensed: the real one is 3.7 km long, so two dull stretches are left out and the
// pieces behind them are moved up. Every house, hedge and height comes from its real place.
// All numbers are metres from the Porta Nigra (+x east, +z south), before anything is moved.

/** Where a stretch ends and where the next one begins, both on the middle of the road, and the direction there. */
const CUTS = [
  { from: [1046.5, -405.7], to: [1740.6, -436.6], way: 0.15 }, // Wasserweg to Avelsbacher Straße, without the railway
  { from: [1891.1, -247.9], to: [2571.8, 87.6], way: 0.6 }, // the long straight of the Avelertal
];
const move = [[0, 0]];
for (const { from, to } of CUTS) move.push([move.at(-1)[0] + from[0] - to[0], move.at(-1)[1] + from[1] - to[1]]);

/** Metres beyond the line across the road at p. */
const past = ([px, pz], way, x, z) => (x - px) * Math.cos(way) + (z - pz) * Math.sin(way);
/** The stretches as [first line, last line, movement]; each line is [point, direction]. */
const PARTS = move.map((m, i) => ({
  a: i ? [CUTS[i - 1].to, CUTS[i - 1].way] : null,
  b: CUTS[i] ? [CUTS[i].from, CUTS[i].way] : null,
  m,
}));

/** The parts of a line that lie in one stretch, moved to where the game has them. */
function clip(points, ids, part, k) {
  const depth = (p) => Math.min(part.a ? past(...part.a, ...p) : 1e9, part.b ? -past(...part.b, ...p) : 1e9),
    out = [];
  let cur = null;
  points.forEach((p, i) => {
    const d = depth(p),
      q = points[i - 1],
      e = q && depth(q);
    if (q && e > 0 !== d > 0) {
      const t = e / (e - d),
        cut = [q[0] + (p[0] - q[0]) * t, q[1] + (p[1] - q[1]) * t],
        // the road itself goes on in the next stretch: both ends are the same crossing
        seam = part.a && Math.abs(past(...part.a, ...cut)) < 0.01 ? k - 1 : k,
        mid = seam === k ? part.b[0] : part.a[0],
        id = Math.hypot(cut[0] - mid[0], cut[1] - mid[1]) < 4 ? `seam${seam}` : `cut${ids?.[i]}-${k}`;
      if (d > 0) out.push((cur = { p: [id.startsWith('seam') ? mid : cut], nd: [id] }));
      else {
        cur.p.push(id.startsWith('seam') ? mid : cut);
        cur.nd.push(id);
        cur = null;
      }
    }
    if (d > 0) {
      if (!cur) out.push((cur = { p: [], nd: [] }));
      cur.p.push(p);
      cur.nd.push(ids?.[i]);
    }
  });
  return out.map((o) => ({ p: o.p.map(([x, z]) => [x + part.m[0], z + part.m[1]]), nd: o.nd }));
}

/**
 * Moves OpenStreetMap elements into the condensed world. `at` and `back` turn a node into metres and metres into a node.
 */
export function condense(elements, at, back) {
  const out = [],
    closed = (g) => g.length > 3 && g[0].lat === g.at(-1).lat && g[0].lon === g.at(-1).lon,
    middle = (g) => [0, 1].map((k) => g.reduce((a, q) => a + at(q)[k], 0) / g.length),
    inside = (part, p) => (!part.a || past(...part.a, ...p) > 0) && (!part.b || past(...part.b, ...p) < 0),
    shift = (g, m) => g.map((q) => back(at(q).map((v, k) => v + m[k])));
  for (const e of elements)
    PARTS.forEach((part, k) => {
      if (e.type === 'node') {
        if (inside(part, at(e))) out.push({ ...e, ...back(at(e).map((v, i) => v + part.m[i])) });
        return;
      }
      if (e.type === 'relation') {
        const g = e.members.find((m) => m.geometry?.length > 1 && m.role !== 'inner')?.geometry;
        if (g && inside(part, middle(g)))
          out.push({
            ...e,
            members: e.members.map((m) => (m.geometry ? { ...m, geometry: shift(m.geometry, part.m) } : m)),
          });
        return;
      }
      if (!e.geometry) return;
      const t = e.tags ?? {},
        g = e.geometry.filter(Boolean);
      if (t.building || (closed(g) && t.highway)) {
        if (inside(part, middle(g))) out.push({ ...e, geometry: shift(g, part.m) });
        return;
      }
      const ring = closed(g),
        pieces = clip(g.map(at), e.nodes, part, k);
      if (!ring) for (const q of pieces) out.push({ ...e, nodes: q.nd, geometry: q.p.map(back) });
      else {
        // an area: what is left of its outline, closed again along the cut
        const p = pieces.flatMap((q) => q.p);
        if (p.length > 2) out.push({ ...e, nodes: undefined, geometry: [...p, p[0]].map(back) });
      }
    });
  return out;
}

const mix = (a, b, t) => a + (b - a) * t;
/** The real ground heights, read from where each stretch really is and levelled so that the road runs on. */
export function condensedHeight(raw) {
  const lift = [0];
  CUTS.forEach((c, i) => lift.push(lift[i] + raw(...c.from) - raw(...c.to)));
  const of = (k, x, z) => raw(x - move[k][0], z - move[k][1]) + lift[k];
  return (x, z) => {
    let k = 0,
      h = null;
    CUTS.forEach((c, i) => {
      const d = past([c.from[0] + move[i][0], c.from[1] + move[i][1]], c.way, x, z);
      if (d > 45) k = i + 1;
      else if (d > -45 && k === i) {
        const t = (d + 45) / 90;
        h = mix(of(i, x, z), of(i + 1, x, z), t * t * (3 - 2 * t));
      }
    });
    return h !== null &&
      k < CUTS.length &&
      past([CUTS[k].from[0] + move[k][0], CUTS[k].from[1] + move[k][1]], CUTS[k].way, x, z) > -45
      ? h
      : of(k, x, z);
  };
}

/** From the real place to the place in the game, for points of the last stretch: the campus. */
export const toCampus = ([x, z]) => [x + move.at(-1)[0], z + move.at(-1)[1]];

/** The way there, as OpenStreetMap names it. */
export const WAY_UP = new Set([
  'In der Reichsabtei',
  'Schöndorfer Straße',
  'Wasserweg',
  'Avelsbacher Straße',
  'Im Avelertal',
  'Kohlenstraße',
]);

/** Where one can drive on the campus: the Universitätsring, the car parks and the Forum. */
export const CAMPUS = [
  [3006, 1058],
  [2938, 1118],
  [2938, 1165],
  [2980, 1238],
  [2912, 1274],
  [2910, 1305],
  [2952, 1388],
  [2992, 1396],
  [3012, 1440],
  [2990, 1500],
  [2985, 1600],
  [3030, 1630],
  [3095, 1625],
  [3140, 1660],
  [3165, 1690],
  [3290, 1625],
  [3338, 1583],
  [3347, 1545],
  [3335, 1510],
  [3150, 1236],
  [3020, 1046],
].map(toCampus);
/** The park with its ponds, only looked at. */
export const PARK = [
  [2850, 1470],
  [3000, 1470],
  [3000, 1690],
  [2850, 1690],
].map(toCampus);
