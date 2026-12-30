// The drivable area: any closed outline, with the distance to its edge and the way back in.
import { area } from './util.js';

/** [[x, z], ...] or, for a plain rectangle, [x0, z0, x1, z1]. */
export const outline = (b) =>
  Array.isArray(b[0])
    ? b
    : [
        [b[0], b[1]],
        [b[2], b[1]],
        [b[2], b[3]],
        [b[0], b[3]],
      ];

/** The outline moved inwards by d metres (outwards when negative). Made for mild corners, not for needles. */
export function shrink(p, d) {
  const q = area(p) > 0 ? p : [...p].reverse(),
    n = q.length,
    side = q.map((a, i) => {
      const b = q[(i + 1) % n],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    });
  return q.map((a, i) => {
    const u = side[(i + n - 1) % n],
      v = side[i],
      k = 1 + u[0] * v[0] + u[1] * v[1];
    return [a[0] + ((u[0] + v[0]) * d) / k, a[1] + ((u[1] + v[1]) * d) / k];
  });
}

const CELL = 16;
export class Area {
  constructor(bounds) {
    this.p = outline(bounds);
    this.e = Float64Array.from(
      this.p.flatMap(([x, z], i, p) => {
        const [ax, az] = p.at(i - 1),
          [dx, dz] = [x - ax, z - az];
        return [ax, az, dx, dz, dx * dx + dz * dz];
      }),
    );
    this.deep = new Map(); // cells far from every edge, found once and remembered
    this.d = 0;
    this.nx = this.nz = 0;
  }
  /** Metres to the edge, negative outside. Leaves the direction back in (or away from the edge) in nx, nz. */
  dist(x, z) {
    let best = Infinity,
      ex = 0,
      ez = 0,
      within = false;
    // all in one pass over plain numbers: this runs for every tree and every corner of the landscape
    for (let i = 0, e = this.e; i < e.length; i += 5) {
      const ox0 = x - e[i],
        oz0 = z - e[i + 1],
        dx = e[i + 2],
        dz = e[i + 3],
        k = ox0 * dx + oz0 * dz,
        t = k <= 0 ? 0 : k >= e[i + 4] ? 1 : k / e[i + 4],
        ox = ox0 - dx * t,
        oz = oz0 - dz * t,
        d = ox * ox + oz * oz;
      if (d < best) {
        best = d;
        ex = ox;
        ez = oz;
      }
      if (oz0 < 0 !== oz0 < dz && ox0 < (dx * oz0) / dz) within = !within;
    }
    const l = Math.sqrt(best) || 1e-9,
      s = within ? 1 : -1;
    this.nx = (ex / l) * s;
    this.nz = (ez / l) * s;
    return (this.d = l * s);
  }
  /** Inside, and at least m metres from the edge? Quick, because most places are far from any edge. */
  has(x, z, m = 0) {
    const i = Math.floor(x / CELL),
      j = Math.floor(z / CELL),
      k = i * 4096 + j;
    let room = this.deep.get(k);
    if (room === undefined)
      this.deep.set(k, (room = this.dist((i + 0.5) * CELL, (j + 0.5) * CELL) - CELL * Math.SQRT1_2));
    return room > m || this.dist(x, z) > m;
  }
}
