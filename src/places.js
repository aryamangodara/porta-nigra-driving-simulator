// Fixed points of the western half of the map, shared by the game and the tools that build the map.
// Metres; heights are relative to the floor of the Porta Nigra.

/** Surface of the Mosel (the river is held at this level by the weir downstream). */
/** The road up to the university and the campus itself: open country, no longer the old town. */
export const uphill = (x, z) => x > 880 || z < -330;
/** The campus of the university, roughly. */
export const onCampus = (x, z) => x > 1520 && z > 740;
export const LEVEL = -10.5;

/** Bridges: the middle of both ends, width, and the height of the road at a and b; road: kerb to kerb, bike: cycle lane. */
export const DECKS = {
  roman: { a: [-1158, 872], b: [-1357.1, 855.3], w: 13, ha: 0, hb: 2.05, road: 9, bike: 1.5 },
  flyover: { a: [-1456.7, 776.2], b: [-1495.4, 768], w: 16.6, ha: 4.7, hb: 4.35 },
};

/** Local frame of a bridge: along (0 at a, len at b) and across (positive on its south side when driving from b to a). */
export function deckFrame({ a, b }) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]),
    ux = (b[0] - a[0]) / len,
    uz = (b[1] - a[1]) / len;
  return {
    len,
    to: (s, t) => [a[0] + ux * s + uz * t, a[1] + uz * s - ux * t],
    from: (x, z) => [(x - a[0]) * ux + (z - a[1]) * uz, (x - a[0]) * uz - (z - a[1]) * ux],
  };
}
/** Rectangle around a bridge: `side` metres beyond its edges, `end` metres beyond its ends. */
export function deckBox(d, side = 0, end = 0) {
  const f = deckFrame(d),
    h = d.w / 2 + side;
  return [f.to(-end, -h), f.to(f.len + end, -h), f.to(f.len + end, h), f.to(-end, h)];
}
/** Room beside a bridge whose ground is drawn separately, because the height map holds the road on top. */
export const UNDER = 7;

/** Middle of the seven Roman piers along the bridge from the city end, and which of them carries the tall shrine. */
export const PIERS = [15.6, 44, 71.4, 97.9, 126.6, 155.7, 178.9],
  SHRINE = 2;

/** The viewing balcony opposite the shrine: half its width along the bridge and how far it swings out over the pier. */
export const BALCONY = { half: 4.2, out: 2.4 };
/** Its curved edge on the north side, from the city end to the west, as [along, across] on the bridge. */
export function balconyEdge(n = 14) {
  const { half, out } = BALCONY,
    R = (half * half + out * out) / (2 * out),
    phi = Math.asin(half / R),
    side = -DECKS.roman.w / 2;
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = -phi + (2 * phi * i) / n;
    return [PIERS[SHRINE] + Math.sin(a) * R, side - (Math.cos(a) * R - (R - out))];
  });
}

/** The Porta Nigra stands at the origin: how far it is turned, and from its own frame (along the gate, towards the city). */
export const THETA = (33.1 * Math.PI) / 180;
const cs = Math.cos(THETA),
  sn = Math.sin(THETA);
export const toWorld = (u, v) => [u * cs - v * sn, u * sn + v * cs];

export const FOUNTAIN_G = [-395.6, 501.2], // Georgsbrunnen on the Kornmarkt
  UNI_AT = [1675, 1245], // the Forum of the university
  MARX = [-598, 639],
  ZOLLKRAN = [-1139.6, 640.3],
  KRAHNEN = [-1074.4, 375.2];

/** Ways to begin a drive: x, z, heading. */
export const KORN_SPAWN = [-417.5, 497.2, 0.2],
  BRIDGE_SPAWN = [-1108, 868.5, 2.98],
  WEST_SPAWN = [-1428.5, 861, -2.34],
  MARX_SPAWN = [-563, 622.5, 2.36],
  CRANE_SPAWN = [-1115, 607, 1.82];
