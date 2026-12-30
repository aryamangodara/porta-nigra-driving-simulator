// What stands where on the campus of the university: parked cars, painted bays, trees and lamps. No Three.js in here, so
// that it can be tested on its own.
import { onCampus } from './places.js';
import { inside, rng } from './util.js';

const BAY_W = 2.5,
  BAY_L = 5,
  AISLE = 6.4,
  END = 6.6; // a lane stays free across both ends of the rows
const TYPES = ['hatch', 'estate', 'suv', 'sedan'];

/** Rows of bays for one car park: [{ x, z, a, tree }], a: direction in which a car stands. */
export function bays(p) {
  let long = [0, 1, 0];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > long[2]) long = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l];
  });
  const [ux, uz] = long,
    U = p.map(([x, z]) => x * ux + z * uz),
    V = p.map(([x, z]) => -x * uz + z * ux),
    [u0, u1, v0, v1] = [Math.min(...U), Math.max(...U), Math.min(...V), Math.max(...V)],
    at = (u, v) => [u * ux - v * uz, u * uz + v * ux],
    wide = v1 - v0,
    n = Math.max(1, Math.floor((wide + 1) / (2 * BAY_L + AISLE))),
    step = wide / n,
    out = [];
  if (wide < BAY_L + AISLE - 1) return out;
  for (let k = 0; k < n; k++)
    for (const side of [0, 1]) {
      if (side && step < 2 * BAY_L + AISLE - 1.2) continue;
      const v = side ? v0 + (k + 1) * step - BAY_L / 2 : v0 + k * step + BAY_L / 2;
      for (let u = u0 + END, i = 0; u < u1 - END; u += BAY_W, i++) {
        const corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([a, b]) => at(u + (a * BAY_W) / 2, v + (b * BAY_L) / 2.05));
        if (!corners.every((q) => inside(p, ...q))) continue;
        const [x, z] = at(u, v);
        // every twelfth bay of the inner rows is a bed with a tree
        out.push({ x, z, a: Math.atan2(ux, -uz) + (side ? 0 : Math.PI), tree: i % 12 === 6 && n > 1 });
      }
    }
  return out;
}

/** Everything that the streets, trees and parked cars of the city have to know before the campus is built. */
export function planCampus(map, surf) {
  const r = rng(1970), // the year in which the university was founded again
    roads = map.roads.filter((q) => q.nd && q.p.some((p) => onCampus(...p))),
    clear = (x, z, d) =>
      roads.every((q) =>
        q.p.every((b, i) => {
          if (!i) return true;
          const a = q.p[i - 1],
            dx = b[0] - a[0],
            dz = b[1] - a[1],
            t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) > (q.n ? q.w / 2 : 1.6) + d;
        }),
      ),
    stand = [],
    cars = [],
    trees = [];
  for (const p of map.carparks)
    for (const b of bays(p)) {
      if (surf(b.x, b.z) !== 1 || !clear(b.x, b.z, 2.7)) continue;
      if (b.tree) {
        trees.push([b.x, b.z]);
        continue;
      }
      stand.push(b);
      if (r() < 0.42)
        cars.push([
          b.x + (r() - 0.5) * 0.25,
          b.z + (r() - 0.5) * 0.25,
          b.a + (r() < 0.3 ? Math.PI : 0) + (r() - 0.5) * 0.05,
          TYPES[Math.floor(r() * TYPES.length)],
        ]);
    }
  // loose groups of trees on the lawns
  for (let x = 1530; x < 2000; x += 10)
    for (let z = 750; z < 1480; z += 10) {
      const a = x + r() * 7,
        b = z + r() * 7,
        group = Math.sin(a * 0.041 + 1) * Math.sin(b * 0.037) + Math.sin(a * 0.013 - b * 0.017) * 0.6;
      if (group + r() * 0.9 < 0.42) continue;
      let free = true;
      for (let k = 0; free && k < 12; k++) {
        const t = (k * Math.PI) / 6;
        free =
          surf(a + Math.cos(t) * 2.2, b + Math.sin(t) * 2.2) === 4 &&
          surf(a + Math.cos(t) * 6, b + Math.sin(t) * 6) !== 5;
      }
      if (free && !map.ponds.some((p) => inside(p, a, b)) && !(Math.hypot(a - SIGN[0], b - SIGN[1]) < 26))
        trees.push([a, b]);
    }
  return { stand, cars, trees };
}
/** The long sign at the main entrance: middle, and the direction in which it is read. */
export const SIGN = [1822, 1285, 1.08];
/** On the ring road, with the entrance ahead. */
export const UNI_SPAWN = [1900, 1252, 2.65];
